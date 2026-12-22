-- Additive experience tools. All application writes remain behind encore_action.
alter table public.messages add column client_event_id uuid unique;
create function public.encore_capture_chat_event() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 -- Only the outer chat RPC supplies this transaction-local value. Ignore inserted metadata.
 new.client_event_id:=nullif(current_setting('encore.client_event_id',true),'')::uuid;
 return new;
end $$;
revoke all on function public.encore_capture_chat_event() from public,anon,authenticated;
create trigger capture_chat_event before insert on public.messages for each row execute function public.encore_capture_chat_event();
alter table public.profiles add column repertoire jsonb not null default '[]', add column open_to_requests boolean not null default true;
create function public.encore_valid_repertoire(items jsonb) returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
declare item jsonb;
begin
 if jsonb_typeof(items) is distinct from 'array' then return false; end if;
 if jsonb_array_length(items)>20 then return false; end if;
 for item in select value from jsonb_array_elements(items) loop
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'title') is distinct from 'string' or jsonb_typeof(item->'artist') is distinct from 'string' or length(trim(item->>'title')) not between 1 and 120 or length(item->>'artist')>100 then return false; end if;
 end loop;
 return true;
end $$;
alter table public.profiles add constraint valid_repertoire check(public.encore_valid_repertoire(repertoire));
revoke all on function public.encore_valid_repertoire(jsonb) from public,anon,authenticated;

create table public.community_schedule(
 id uuid primary key default gen_random_uuid(),title text not null check(length(trim(title)) between 1 and 100),
 cohort text not null check(cohort in('13-15','16-17','18+')),starts_at timestamptz not null,ends_at timestamptz not null,
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),cancelled_at timestamptz,
 check(ends_at>starts_at and ends_at<=starts_at+interval '8 hours')
);
create index community_schedule_upcoming on public.community_schedule(cohort,ends_at);
create table public.schedule_rsvps(schedule_id uuid references public.community_schedule(id) on delete cascade,user_id uuid references public.profiles(id) on delete cascade,created_at timestamptz not null default now(),primary key(schedule_id,user_id));
create table public.session_feedback(
 session_id uuid references public.sessions(id) on delete cascade,user_id uuid references public.profiles(id) on delete cascade,
 sound integer not null check(sound between 1 and 5),connection integer not null check(connection between 1 and 5),
 note text not null default '' check(length(note)<=500),created_at timestamptz not null default now(),primary key(session_id,user_id)
);
-- Insert before queue rows disappear. Unconnected matches never contribute to the estimate.
create table public.queue_wait_samples(session_id uuid primary key references public.sessions(id) on delete cascade,musician_seconds numeric not null check(musician_seconds>=0),listener_seconds numeric not null check(listener_seconds>=0));
create function public.encore_capture_queue_wait() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into queue_wait_samples(session_id,musician_seconds,listener_seconds)
 select new.id,greatest(0,extract(epoch from(new.created_at-m.joined_at))),greatest(0,extract(epoch from(new.created_at-l.joined_at)))
 from queue_entries m,queue_entries l where m.user_id=new.musician_id and m.role='musician' and l.user_id=new.listener_id and l.role='listener';
 return new;
end $$;
revoke all on function public.encore_capture_queue_wait() from public,anon,authenticated;
create trigger capture_queue_wait after insert on public.sessions for each row execute function public.encore_capture_queue_wait();

create table public.experience_operations(day date not null default current_date,action text not null check(action in('queue_join','session_join')),successes bigint not null default 0,failures bigint not null default 0,primary key(day,action));
create table public.experience_health(id integer primary key check(id=1),last_attempt_at timestamptz,last_success_at timestamptz,status text check(status in('start','ok','error')),last_error text,recording_since timestamptz not null default now());
insert into public.experience_health(id) values(1);
create table public.experience_budget(id integer primary key check(id=1),database_bytes bigint check(database_bytes>0),connection_minutes numeric check(connection_minutes>0),updated_at timestamptz,updated_by uuid references auth.users(id));
insert into public.experience_budget(id) values(1);
do $$ declare t text; begin
 foreach t in array array['community_schedule','schedule_rsvps','session_feedback','queue_wait_samples','experience_operations','experience_health','experience_budget'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
create function public.encore_maintenance_heartbeat(p_status text,p_error text default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_status not in('start','ok','error') or p_status is null then raise exception 'Invalid maintenance status.'; end if;
 update experience_health set last_attempt_at=now(),last_success_at=case when p_status='ok' then now() else last_success_at end,status=p_status,last_error=case when p_status='error' then left(coalesce(p_error,'Maintenance failed'),240) else null end where id=1;
end $$;
create function public.encore_record_operation(p_action text,p_success boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_action not in('queue_join','session_join') or p_action is null or p_success is null then raise exception 'Invalid operation.'; end if;
 insert into experience_operations(day,action,successes,failures) values((now() at time zone 'UTC')::date,p_action,case when p_success then 1 else 0 end,case when p_success then 0 else 1 end)
 on conflict(day,action) do update set successes=experience_operations.successes+excluded.successes,failures=experience_operations.failures+excluded.failures;
end $$;
revoke all on function public.encore_maintenance_heartbeat(text,text),public.encore_record_operation(text,boolean) from public,anon,authenticated;
grant execute on function public.encore_maintenance_heartbeat(text,text),public.encore_record_operation(text,boolean) to service_role;

alter function public.encore_action(text,jsonb) rename to encore_action_usernames;
revoke all on function public.encore_action_usernames(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid();result jsonb;sid uuid;event community_schedule%rowtype;my_cohort text;estimate jsonb;items jsonb;is_admin boolean;my_role text;
begin
 if me is null then raise exception 'Sign in to continue.'; end if;
 select cohort into my_cohort from eligibility where user_id=me;
 is_admin:=public.is_moderator(me) and coalesce(auth.jwt()->>'aal','')='aal2';
 if p_action in('admin_schedule','admin_schedule_cancel','admin_observability','admin_budget_save') then
  if not is_admin then raise exception 'Moderator access and two-factor verification are required.'; end if;
  if p_action='admin_schedule' then
   if (p_payload->>'starts_at')::timestamptz<=now() or (p_payload->>'starts_at')::timestamptz>now()+interval '1 year' then raise exception 'Choose a future listening window within one year.'; end if;
   if (select count(*) from community_schedule where cancelled_at is null and ends_at>now())>=100 then raise exception 'Please cancel an existing window first.'; end if;
   insert into community_schedule(title,cohort,starts_at,ends_at,created_by) values(trim(p_payload->>'title'),p_payload->>'cohort',(p_payload->>'starts_at')::timestamptz,(p_payload->>'ends_at')::timestamptz,me) returning id into sid;
   insert into moderation_audit(actor_id,action,reference) values(me,p_action,sid::text);return jsonb_build_object('saved',true,'id',sid);
  elsif p_action='admin_schedule_cancel' then
   update community_schedule set cancelled_at=coalesce(cancelled_at,now()) where id=(p_payload->>'schedule_id')::uuid;
   if not found then raise exception 'Listening window not found.'; end if;
   insert into moderation_audit(actor_id,action,reference) values(me,p_action,p_payload->>'schedule_id');return '{"saved":true}';
  elsif p_action='admin_budget_save' then
   update experience_budget set database_bytes=nullif(p_payload->>'database_bytes','')::bigint,connection_minutes=nullif(p_payload->>'connection_minutes','')::numeric,updated_at=now(),updated_by=me where id=1;
   insert into moderation_audit(actor_id,action) values(me,p_action);return '{"saved":true}';
  else
   return jsonb_build_object(
    'database',jsonb_build_object('status','ok','measured_at',now()),
    'maintenance',(select to_jsonb(h)-'id'-'recording_since' from experience_health h where id=1),
    'cleanup',jsonb_build_object('pending',(select count(*) from media_teardown where completed_at is null),'failed',(select count(*) from media_teardown where completed_at is null and last_error is not null),'oldest_pending_at',(select min(cutoff) from media_teardown where completed_at is null)),
    'activity',jsonb_build_object('active_sessions',(select count(*) from sessions where ended_at is null),'queue_entries',(select count(*) from queue_entries),'stale_queue_entries',(select count(*) from queue_entries where heartbeat_at<now()-interval '60 seconds'),'unconnected_ended_24h',(select count(*) from sessions where connected_at is null and ended_at>now()-interval '24 hours'),'queue_attempts_today',(select coalesce(sum(successes+failures),0) from experience_operations where day=(now() at time zone 'UTC')::date and action='queue_join'),'queue_failures_today',(select coalesce(sum(failures),0) from experience_operations where day=(now() at time zone 'UTC')::date and action='queue_join'),'operation_recording_since',(select recording_since from experience_health where id=1)),
    'usage',jsonb_build_object('database_bytes',pg_database_size(current_database()),'connection_minutes',(select coalesce(sum(greatest(0,extract(epoch from(least(coalesce(ended_at,now()),now())-greatest(connected_at,(date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')))))*2/60),0) from sessions where connected_at is not null and coalesce(ended_at,now())>=(date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')),'period_start',(date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'),'capacity',(select capacity from launch_settings where id=1),'database_allowance_bytes',(select database_bytes from experience_budget where id=1),'connection_allowance_minutes',(select connection_minutes from experience_budget where id=1),'allowances_updated_at',(select updated_at from experience_budget where id=1),'provider_bandwidth_bytes',null,'provider_billing_total',null),
    'feedback',jsonb_build_object('count',(select count(*) from session_feedback),'sound_average',(select avg(sound) from session_feedback),'connection_average',(select avg(connection) from session_feedback),'recent',(select coalesce(jsonb_agg(f order by f.created_at desc),'[]') from(select * from session_feedback order by created_at desc limit 20) f)),
    'scheduled_sessions',(select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('going',false) order by c.starts_at),'[]') from community_schedule c where ends_at>now()-interval '1 day')
   );
  end if;
 end if;
 if p_action='musician_settings' then
  items:=p_payload->'repertoire';
  if not public.encore_valid_repertoire(items) or items is null or jsonb_typeof(p_payload->'open_to_requests') is distinct from 'boolean' then raise exception 'Use up to 20 repertoire songs with a title and artist, and set open to requests.'; end if;
  update profiles set repertoire=items,open_to_requests=(p_payload->>'open_to_requests')::boolean where id=me;
  if not found then raise exception 'Claim your invitation first.'; end if;return '{"saved":true}';
 end if;
 if p_action='schedule_rsvp' then
  if not public.identity_allowed(me) then raise exception 'Your account is not eligible for a community RSVP yet.'; end if;
  select * into event from community_schedule where id=(p_payload->>'schedule_id')::uuid and cohort=my_cohort and ends_at>now() and cancelled_at is null for update;
  if not found then raise exception 'This listening window is cancelled or unavailable in your cohort.'; end if;
  if coalesce((p_payload->>'going')::boolean,false) then insert into schedule_rsvps(schedule_id,user_id) values(event.id,me) on conflict do nothing;else delete from schedule_rsvps where schedule_id=event.id and user_id=me;end if;
  return '{"saved":true}';
 end if;
 if p_action='session_feedback' then
  sid:=(p_payload->>'session_id')::uuid;
  if not exists(select 1 from sessions where id=sid and me in(musician_id,listener_id) and ended_at is not null) then raise exception 'Ended-session membership is required for private feedback.'; end if;
  if length(coalesce(p_payload->>'note',''))>500 then raise exception 'Keep the feedback note to 500 characters.'; end if;
  insert into session_feedback(session_id,user_id,sound,connection,note) values(sid,me,(p_payload->>'sound')::integer,(p_payload->>'connection')::integer,coalesce(p_payload->>'note','')) on conflict(session_id,user_id) do nothing;
  return '{"saved":true}';
 end if;
 if p_action='request_create' then
  -- Serialize against the performer's switch; receipts do not allow a new request around it.
  perform 1 from profiles p join sessions s on s.musician_id=p.id where s.id=(p_payload->>'session_id')::uuid and me=s.listener_id and s.ended_at is null for update of p;
  if exists(select 1 from profiles p join sessions s on s.musician_id=p.id where s.id=(p_payload->>'session_id')::uuid and me=s.listener_id and not p.open_to_requests) then
   -- An already committed event is an idempotent retry, not a new request.
   if not exists(select 1 from delivery_receipts where id=nullif(p_payload->>'client_event_id','')::uuid and sender_id=me and session_id=(p_payload->>'session_id')::uuid and kind='request_create') then raise exception 'Song requests are closed for this musician.'; end if;
  end if;
 end if;
 if p_action='chat' then
  perform set_config('encore.client_event_id',coalesce(nullif(p_payload->>'client_event_id','')::uuid::text,''),true);
 end if;
 result:=public.encore_action_usernames(p_action,p_payload);
 if p_action='chat' then perform set_config('encore.client_event_id','',true); end if;
 if p_action<>'snapshot' then return result; end if;
 select role into my_role from queue_entries where user_id=me;
 select case when count(*)>=3 then jsonb_build_object('samples',count(*),'lower_seconds',floor(percentile_cont(0.25) within group(order by seconds)),'upper_seconds',ceil(percentile_cont(0.75) within group(order by seconds))) else null end into estimate
 from(select case when my_role='musician' then w.musician_seconds when my_role='listener' then w.listener_seconds else greatest(w.musician_seconds,w.listener_seconds) end seconds from queue_wait_samples w join sessions s on s.id=w.session_id where s.cohort=my_cohort and s.connected_at>now()-interval '24 hours' and public.identity_allowed(me)) measured;
 return result||jsonb_build_object(
  'readiness',jsonb_build_array(
   jsonb_build_object('key','profile','label','Claim your invitation and create a profile','ready',exists(select 1 from profiles where id=me)),
   jsonb_build_object('key','identity','label','Complete the age and identity review','ready',exists(select 1 from eligibility where user_id=me and cohort is not null and verified_until>now())),
   jsonb_build_object('key','country','label','Have verified access in India','ready',exists(select 1 from eligibility where user_id=me and country='IN')),
   jsonb_build_object('key','restriction','label','Account access is active','ready',exists(select 1 from eligibility where user_id=me and not restricted)),
   jsonb_build_object('key','guardian','label','Have a verified guardian’s current approval for teen access','ready',coalesce(my_cohort='18+',false) or exists(select 1 from guardian_consents c join auth.users u on lower(u.email)=lower(c.teen_email) join eligibility g on g.user_id=c.guardian_id where u.id=me and c.granted and c.verified and g.cohort='18+' and g.verified_until>now() and not g.restricted)),
   jsonb_build_object('key','privacy','label','Community privacy review is ready','ready',(select privacy_ready from launch_settings where id=1)),
   jsonb_build_object('key','rights','label','Music usage review is ready','ready',(select rights_ready from launch_settings where id=1)),
   jsonb_build_object('key','guardian_process','label','Teen consent process is ready','ready',coalesce(my_cohort='18+',false) or (select guardian_process_ready from launch_settings where id=1)),
   jsonb_build_object('key','coverage','label','A community organizer is on duty for teen rooms','ready',coalesce(my_cohort='18+',false) or public.staffed()),
   jsonb_build_object('key','cleanup','label','Your previous room has finished closing','ready',not exists(select 1 from media_teardown t join sessions s on s.id=t.session_id where me in(s.musician_id,s.listener_id) and t.completed_at is null)),
   jsonb_build_object('key','capacity','label','A community call slot is available','ready',(select count(*) from sessions where ended_at is null)<(select capacity from launch_settings where id=1) or exists(select 1 from sessions where ended_at is null and me in(musician_id,listener_id)))
  ),
  'wait_estimate',estimate,
  'scheduled_sessions',(select coalesce(jsonb_agg((to_jsonb(c)-'created_by')||jsonb_build_object('going',exists(select 1 from schedule_rsvps r where r.schedule_id=c.id and r.user_id=me)) order by c.starts_at),'[]') from community_schedule c where c.cohort=my_cohort and public.identity_allowed(me) and c.ends_at>now()-interval '1 day'),
  'own_feedback_session_ids',(select coalesce(jsonb_agg(session_id),'[]') from session_feedback where user_id=me),
  'own_feedback',(select coalesce(jsonb_agg(to_jsonb(f)-'user_id'),'[]') from session_feedback f where user_id=me),
  'feedback_pending_sessions',(select coalesce(jsonb_agg(p order by p.ended_at desc),'[]') from(select s.id,s.ended_at from sessions s where me in(s.musician_id,s.listener_id) and s.ended_at>now()-interval '30 days' and not exists(select 1 from session_feedback f where f.session_id=s.id and f.user_id=me) order by s.ended_at desc limit 5) p)
 );
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
