-- Apply to a dedicated Supabase project. Browser users only execute encore_action.
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default 'Music lover' check(length(display_name) between 1 and 60),
 bio text not null default '' check(length(bio)<=300),
 instruments text[] not null default '{}', genres text[] not null default '{}', languages text[] not null default '{English}',
 created_at timestamptz not null default now()
);
create table public.eligibility (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 cohort text check(cohort in ('13-15','16-17','18+')), country text not null default 'IN',
 verified_until timestamptz, restricted boolean not null default false,
 review_reference text, updated_at timestamptz not null default now()
);
create table public.moderators(user_id uuid primary key references auth.users(id), heartbeat_at timestamptz, on_duty boolean not null default false);
create table public.launch_settings(id integer primary key check(id=1), privacy_ready boolean not null default false, rights_ready boolean not null default false, guardian_process_ready boolean not null default false, capacity integer not null default 10 check(capacity between 1 and 100));
insert into public.launch_settings(id) values(1);
create table public.invitations(id uuid primary key default gen_random_uuid(),email text not null,token_hash text unique not null,cohort text not null check(cohort in ('13-15','16-17','18+')), guardian_id uuid references auth.users(id), expires_at timestamptz not null default now()+interval '7 days',claimed_by uuid references auth.users(id),created_at timestamptz default now());
create table public.guardian_consents(id uuid primary key default gen_random_uuid(),guardian_id uuid not null references auth.users(id),teen_email text not null,granted boolean not null default false,policy_version text not null default '2026-11-06',review_reference text,verified boolean not null default false,updated_at timestamptz not null default now(),unique(guardian_id,teen_email));
create table public.queue_entries(user_id uuid primary key references public.profiles(id) on delete cascade,role text not null check(role in ('musician','listener')),languages text[] not null,genres text[] not null default '{}',instruments text[] not null default '{}',broad boolean not null default false,joined_at timestamptz not null default now(),heartbeat_at timestamptz not null default now());
create table public.sessions(id uuid primary key default gen_random_uuid(),musician_id uuid not null references public.profiles(id),listener_id uuid not null references public.profiles(id),cohort text not null,room_name text not null unique default 'encore-'||gen_random_uuid()::text,created_at timestamptz not null default now(),connected_at timestamptz,ended_at timestamptz,end_reason text,musician_seen timestamptz not null default now(),listener_seen timestamptz not null default now(),check(musician_id<>listener_id));
create index sessions_open on public.sessions(musician_id,listener_id) where ended_at is null;
alter table public.sessions add column musician_media_joined boolean not null default false, add column listener_media_joined boolean not null default false, add column musician_media_lost_at timestamptz, add column listener_media_lost_at timestamptz;
create table public.messages(id uuid primary key default gen_random_uuid(),session_id uuid not null references public.sessions(id),sender_id uuid not null references public.profiles(id),body text not null check(length(body) between 1 and 500),created_at timestamptz not null default now());
create table public.song_requests(id uuid primary key default gen_random_uuid(),session_id uuid not null references public.sessions(id),title text not null check(length(title) between 1 and 120),artist text not null default '' check(length(artist)<=100),status text not null default 'pending' check(status in ('pending','accepted','declined','completed')),suggestion text check(length(suggestion)<=220),created_at timestamptz default now());
create unique index one_active_request on public.song_requests(session_id) where status in ('pending','accepted');
create table public.applause(session_id uuid not null references public.sessions(id),sender_id uuid not null references public.profiles(id),musician_id uuid not null references public.profiles(id),created_at timestamptz default now(),primary key(session_id,sender_id));
create table public.follows(follower_id uuid references public.profiles(id) on delete cascade,musician_id uuid references public.profiles(id) on delete cascade,created_at timestamptz default now(),primary key(follower_id,musician_id),check(follower_id<>musician_id));
create table public.blocks(blocker_id uuid references public.profiles(id) on delete cascade,blocked_id uuid references public.profiles(id) on delete cascade,created_at timestamptz default now(),primary key(blocker_id,blocked_id),check(blocker_id<>blocked_id));
create table public.reports(id uuid primary key default gen_random_uuid(),session_id uuid references public.sessions(id),reporter_id uuid references public.profiles(id),reported_id uuid references public.profiles(id),reason text not null check(length(reason) between 1 and 1000),status text not null default 'open',created_at timestamptz default now());
create table public.moderation_audit(id uuid primary key default gen_random_uuid(),actor_id uuid references auth.users(id),subject_id uuid,action text not null,reference text,created_at timestamptz default now());
create table public.media_teardown(id uuid primary key default gen_random_uuid(),session_id uuid unique not null references public.sessions(id),room_name text not null,participant_ids uuid[] not null,cutoff timestamptz not null default now(),completed_at timestamptz,attempts integer not null default 0,last_error text);
create table public.deletion_requests(user_id uuid primary key references auth.users(id),requested_at timestamptz default now(),completed_at timestamptz);

create function public.is_moderator(p_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select exists(select 1 from moderators where user_id=p_id) $$;
create function public.staffed() returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select exists(select 1 from moderators where on_duty and heartbeat_at>now()-interval '45 seconds') $$;
create function public.identity_allowed(p_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from eligibility e where e.user_id=p_id and e.cohort is not null and e.country='IN' and not e.restricted and e.verified_until>now() and (e.cohort='18+' or exists(select 1 from guardian_consents c join auth.users u on lower(u.email)=lower(c.teen_email) join eligibility g on g.user_id=c.guardian_id where u.id=p_id and c.granted and c.verified and g.cohort='18+' and g.verified_until>now() and not g.restricted)))
$$;
create function public.is_eligible(p_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select public.identity_allowed(p_id) and exists(select 1 from eligibility e,launch_settings l where e.user_id=p_id and l.id=1 and l.privacy_ready and l.rights_ready and (e.cohort='18+' or (l.guardian_process_ready and public.staffed()))) $$;
create function public.same_cohort(p_a uuid,p_b uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select exists(select 1 from eligibility a join eligibility b on a.cohort=b.cohort where a.user_id=p_a and b.user_id=p_b and public.identity_allowed(p_a) and public.identity_allowed(p_b) and not exists(select 1 from blocks where (blocker_id=p_a and blocked_id=p_b) or (blocker_id=p_b and blocked_id=p_a))) $$;
create function public.in_session(p_session uuid,p_user uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$ select exists(select 1 from sessions where id=p_session and p_user in (musician_id,listener_id) and public.same_cohort(musician_id,listener_id)) $$;
create function public.end_encore_session(p_session uuid,p_reason text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update sessions set ended_at=now(),end_reason=p_reason where id=p_session and ended_at is null;
 insert into media_teardown(session_id,room_name,participant_ids) select id,room_name,array[musician_id,listener_id] from sessions where id=p_session and ended_at is not null on conflict(session_id) do nothing;
end $$;
create function public.encore_sweep() returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s record;
begin
 delete from queue_entries where heartbeat_at<now()-interval '60 seconds' or not public.is_eligible(user_id);
 for s in select * from sessions where ended_at is null and (not public.is_eligible(musician_id) or not public.is_eligible(listener_id) or not public.same_cohort(musician_id,listener_id) or cohort is distinct from (select e.cohort from eligibility e where e.user_id=musician_id) or musician_seen<now()-interval '20 seconds' or listener_seen<now()-interval '20 seconds' or (connected_at is null and created_at<now()-interval '25 seconds') or musician_media_lost_at<now()-interval '15 seconds' or listener_media_lost_at<now()-interval '15 seconds') loop
  perform public.end_encore_session(s.id,'The session ended because access or the connection changed.');
 end loop;
 delete from follows where not public.same_cohort(follower_id,musician_id);
 delete from messages m where created_at<now()-interval '24 hours' and not exists(select 1 from reports r where r.session_id=m.session_id and r.created_at>now()-interval '180 days');
 delete from messages where created_at<now()-interval '180 days';
 delete from reports where status='closed' and created_at<now()-interval '180 days';
end $$;

create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 me uuid:=auth.uid(); other uuid; sid uuid; s sessions%rowtype; q queue_entries%rowtype; candidate queue_entries%rowtype;
 e eligibility%rowtype; iv invitations%rowtype; req song_requests%rowtype; guardian guardian_consents%rowtype;
 my_email text; result jsonb; a text; new_status text;
begin
 if me is null then raise exception 'Sign in to continue.'; end if;
 select lower(email) into my_email from auth.users where id=me;
 perform public.encore_sweep();
 if p_action='invite_claim' then
  select * into iv from invitations where token_hash=p_payload->>'token_hash' and lower(email)=my_email and expires_at>now() and (claimed_by is null or claimed_by=me) for update;
  if iv.id is null then raise exception 'This invitation is invalid, expired, or belongs to another email.'; end if;
  if iv.cohort<>'18+' and not exists(select 1 from guardian_consents c join eligibility g on g.user_id=c.guardian_id where c.guardian_id=iv.guardian_id and lower(c.teen_email)=my_email and c.granted and c.verified and g.cohort='18+' and g.verified_until>now() and not g.restricted) then raise exception 'Verified guardian approval is required before joining.'; end if;
  insert into profiles(id,display_name) values(me,left(coalesce(nullif(trim(p_payload->>'display_name'),''),'Music lover'),60)) on conflict do nothing;
  insert into eligibility(user_id) values(me) on conflict do nothing;
  update invitations set claimed_by=me where id=iv.id;
  return jsonb_build_object('claimed',true);
 end if;
 if p_action='guardian_consent' then
  if not exists(select 1 from eligibility where user_id=me and cohort='18+' and verified_until>now() and not restricted) then raise exception 'Your adult identity must be verified before managing consent.'; end if;
  select * into guardian from guardian_consents where guardian_id=me and lower(teen_email)=lower(p_payload->>'teen_email') for update;
  if guardian.id is null then raise exception 'The community team must first link your guardian application.'; end if;
  update guardian_consents set granted=coalesce((p_payload->>'granted')::boolean,false),updated_at=now() where id=guardian.id;
  perform public.encore_sweep();
  return jsonb_build_object('saved',true);
 end if;
 if p_action='profile_save' then
  update profiles set display_name=trim(p_payload->>'display_name'),bio=coalesce(p_payload->>'bio',''),genres=array(select jsonb_array_elements_text(coalesce(p_payload->'genres','[]'))),instruments=array(select jsonb_array_elements_text(coalesce(p_payload->'instruments','[]'))),languages=array(select jsonb_array_elements_text(coalesce(p_payload->'languages','["English"]'))) where id=me;
  if not found then raise exception 'Claim your invitation first.'; end if;
  return jsonb_build_object('saved',true);
 end if;
 if p_action='deletion_request' then
  insert into deletion_requests(user_id) values(me) on conflict do nothing;
  update eligibility set restricted=true where user_id=me;
  perform public.encore_sweep();
  return jsonb_build_object('requested',true);
 end if;
 if p_action like 'admin_%' then
  if not public.is_moderator(me) or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Moderator access and two-factor verification are required.'; end if;
  other:=nullif(p_payload->>'user_id','')::uuid;
  case p_action
   when 'admin_duty' then update moderators set on_duty=coalesce((p_payload->>'on_duty')::boolean,false),heartbeat_at=now() where user_id=me;
   when 'admin_restrict' then update eligibility set restricted=true where user_id=other;
   when 'admin_verify' then
    if length(coalesce(p_payload->>'reference',''))<4 then raise exception 'A verification review reference is required.'; end if;
    if (p_payload->>'verified_until')::timestamptz<=now() or (p_payload->>'verified_until')::timestamptz>now()+interval '1 year' then raise exception 'Set the earlier of the next age boundary or one year.'; end if;
    update eligibility set cohort=p_payload->>'cohort',verified_until=(p_payload->>'verified_until')::timestamptz,review_reference=p_payload->>'reference',updated_at=now() where user_id=other;
    if not found then raise exception 'Account not found.'; end if;
   when 'admin_guardian_link' then
    if length(coalesce(p_payload->>'reference',''))<4 or not exists(select 1 from eligibility where user_id=other and cohort='18+' and verified_until>now() and not restricted) then raise exception 'A verified adult guardian and relationship review reference are required.'; end if;
    insert into guardian_consents(guardian_id,teen_email,verified,review_reference) values(other,lower(p_payload->>'teen_email'),true,p_payload->>'reference') on conflict(guardian_id,teen_email) do update set verified=true,granted=false,review_reference=excluded.review_reference;
   when 'admin_invite' then
    insert into invitations(email,token_hash,cohort,guardian_id) values(lower(p_payload->>'email'),p_payload->>'token_hash',p_payload->>'cohort',nullif(p_payload->>'guardian_id','')::uuid);
   when 'admin_resolve' then update reports set status='closed' where id=(p_payload->>'report_id')::uuid;
   when 'admin_end' then perform public.end_encore_session((p_payload->>'session_id')::uuid,'Ended by the community team.');
   when 'admin_launch' then update launch_settings set privacy_ready=coalesce((p_payload->>'privacy_ready')::boolean,false),rights_ready=coalesce((p_payload->>'rights_ready')::boolean,false),guardian_process_ready=coalesce((p_payload->>'guardian_process_ready')::boolean,false) where id=1;
   when 'admin_snapshot' then return jsonb_build_object('profiles',(select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('eligibility',to_jsonb(el))),'[]') from profiles p join eligibility el on el.user_id=p.id),'reports',(select coalesce(jsonb_agg(r),'[]') from reports r where status='open'),'consents',(select coalesce(jsonb_agg(c),'[]') from guardian_consents c),'settings',(select to_jsonb(l) from launch_settings l where id=1),'duty',(select to_jsonb(m) from moderators m where user_id=me),'deletions',(select coalesce(jsonb_agg(d),'[]') from deletion_requests d where completed_at is null));
   else raise exception 'Unknown moderator action.';
  end case;
  insert into moderation_audit(actor_id,subject_id,action,reference) values(me,other,p_action,p_payload->>'reference');
  perform public.encore_sweep();
  return jsonb_build_object('saved',true);
 end if;
 if p_action='snapshot' then
  select * into s from sessions where me in (musician_id,listener_id) and ended_at is null limit 1;
  if s.id is not null then
   if me=s.musician_id then update sessions set musician_seen=now() where id=s.id; else update sessions set listener_seen=now() where id=s.id; end if;
  end if;
  update queue_entries set heartbeat_at=now() where user_id=me;
  return jsonb_build_object(
   'profile',(select to_jsonb(p) from profiles p where id=me),
   'eligibility',(select to_jsonb(el)||jsonb_build_object('allowed',public.is_eligible(me)) from eligibility el where user_id=me),
   'staffed',public.staffed(),'launch_ready',(select privacy_ready and rights_ready from launch_settings where id=1),
   'is_moderator',public.is_moderator(me),
   'queue',(select to_jsonb(qe) from queue_entries qe where user_id=me),
   'session',(select to_jsonb(ss) from sessions ss where id=s.id),
   'partner',(select to_jsonb(p) from profiles p where p.id=case when me=s.musician_id then s.listener_id else s.musician_id end and public.same_cohort(me,p.id)),
   'messages',(select coalesce(jsonb_agg(m order by m.created_at),'[]') from messages m where session_id=s.id and created_at>now()-interval '24 hours'),
   'requests',(select coalesce(jsonb_agg(r order by r.created_at),'[]') from song_requests r where session_id=s.id),
   'following',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from follows f join profiles p on p.id=f.musician_id where f.follower_id=me and public.same_cohort(me,p.id)),
   'applause_count',(select count(*) from applause where musician_id=me),
   'follower_count',(select count(*) from follows where musician_id=me),
   'consents',(select coalesce(jsonb_agg(c),'[]') from guardian_consents c where guardian_id=me)
  );
 end if;
 -- End/report/block/cancel must remain available even when eligibility has just expired.
 if p_action='queue_cancel' then delete from queue_entries where user_id=me; return '{}'; end if;
 if p_action in ('session_end','report','block','applause') then
  select * into s from sessions where id=(p_payload->>'session_id')::uuid and me in (musician_id,listener_id);
  if s.id is null then raise exception 'Session membership is required.'; end if;
  other:=case when s.musician_id=me then s.listener_id else s.musician_id end;
  if p_action in ('report','block') then
   insert into blocks(blocker_id,blocked_id) values(me,other) on conflict do nothing;
   insert into reports(session_id,reporter_id,reported_id,reason) values(s.id,me,other,left(coalesce(nullif(trim(p_payload->>'reason'),''),'Blocked by participant'),1000));
   delete from follows where (follower_id=me and musician_id=other) or (follower_id=other and musician_id=me);
  end if;
  if p_action='applause' then
   if me<>s.listener_id then raise exception 'Only the listener can applaud the musician.'; end if;
   insert into applause(session_id,sender_id,musician_id) values(s.id,me,s.musician_id) on conflict do nothing;
  else perform public.end_encore_session(s.id,case when p_action='session_end' then 'The session has ended.' else 'The session was reported or blocked.' end); end if;
  return jsonb_build_object('saved',true);
 end if;
 if not public.is_eligible(me) then raise exception 'Your account is not eligible yet. Check verification, guardian approval, moderator coverage, and launch readiness.'; end if;
 if p_action='queue_join' then
  -- A short global transaction lock is appropriate for this ten-room beta.
  perform pg_advisory_xact_lock(719031);
  if exists(select 1 from media_teardown t join sessions ss on ss.id=t.session_id where me in (ss.musician_id,ss.listener_id) and t.completed_at is null) then raise exception 'Your previous room is still closing. Try again in a moment.'; end if;
  select * into s from sessions where me in (musician_id,listener_id) and ended_at is null;
  if s.id is not null then return jsonb_build_object('session_id',s.id); end if;
  if (select count(*) from sessions where ended_at is null)>=(select capacity from launch_settings where id=1) then raise exception 'The beta is at capacity. Please try again shortly.'; end if;
  if jsonb_array_length(coalesce(p_payload->'languages','[]'))=0 then raise exception 'Choose at least one music language.'; end if;
  if coalesce((p_payload->>'broad')::boolean,false) and not exists(select 1 from queue_entries where user_id=me and joined_at<=now()-interval '30 seconds') then raise exception 'You can broaden your preferences after 30 seconds.'; end if;
  insert into queue_entries(user_id,role,languages,genres,instruments,broad) values(me,p_payload->>'role',array(select jsonb_array_elements_text(p_payload->'languages')),array(select jsonb_array_elements_text(coalesce(p_payload->'genres','[]'))),array(select jsonb_array_elements_text(coalesce(p_payload->'instruments','[]'))),coalesce((p_payload->>'broad')::boolean,false)) on conflict(user_id) do update set heartbeat_at=now(),broad=excluded.broad;
  select * into q from queue_entries where user_id=me;
  select qe.* into candidate from queue_entries qe join eligibility el on el.user_id=qe.user_id join eligibility mine on mine.user_id=me
   where qe.user_id<>me and qe.role<>q.role and el.cohort=mine.cohort and public.is_eligible(qe.user_id) and qe.languages&&q.languages
   and (qe.broad or q.broad or ((cardinality(q.genres)=0 or cardinality(qe.genres)=0 or qe.genres&&q.genres) and (cardinality(q.instruments)=0 or cardinality(qe.instruments)=0 or qe.instruments&&q.instruments)))
   and not exists(select 1 from blocks b where (b.blocker_id=me and b.blocked_id=qe.user_id) or (b.blocker_id=qe.user_id and b.blocked_id=me))
   and not exists(select 1 from sessions ss where qe.user_id in (ss.musician_id,ss.listener_id) and ss.ended_at is null)
   and not exists(select 1 from media_teardown t join sessions ss on ss.id=t.session_id where qe.user_id in (ss.musician_id,ss.listener_id) and t.completed_at is null)
   order by qe.joined_at limit 1 for update of qe skip locked;
  if candidate.user_id is not null then
   insert into sessions(musician_id,listener_id,cohort) select case when q.role='musician' then me else candidate.user_id end,case when q.role='listener' then me else candidate.user_id end,cohort from eligibility where user_id=me returning * into s;
   delete from queue_entries where user_id in(me,candidate.user_id);
   return jsonb_build_object('session_id',s.id);
  end if;
  return jsonb_build_object('waiting',true,'joined_at',q.joined_at);
 end if;
 if p_action='follow' then
  other:=(p_payload->>'musician_id')::uuid;
  if not public.same_cohort(me,other) then raise exception 'This musician is not available in your age group.'; end if;
  if coalesce((p_payload->>'following')::boolean,true) then insert into follows values(me,other,now()) on conflict do nothing; else delete from follows where follower_id=me and musician_id=other; end if;
  return jsonb_build_object('saved',true);
 end if;
 sid:=(p_payload->>'session_id')::uuid;
 select * into s from sessions where id=sid and ended_at is null and me in (musician_id,listener_id);
 if s.id is null or not public.same_cohort(s.musician_id,s.listener_id) then raise exception 'An active session membership is required.'; end if;
 case p_action
  when 'session_join' then return jsonb_build_object('room_name',s.room_name,'session_id',s.id,'role',case when me=s.musician_id then 'musician' else 'listener' end);
  when 'session_connected' then null; -- Trusted media presence comes only from signed LiveKit webhooks.
  when 'chat' then
   if (select count(*) from messages where sender_id=me and created_at>now()-interval '1 minute')>=15 then raise exception 'Please slow down before sending another message.'; end if;
   insert into messages(session_id,sender_id,body) values(s.id,me,trim(p_payload->>'body'));
  when 'request_create' then
   if me<>s.listener_id then raise exception 'Only the listener can request a song.'; end if;
   if (select count(*) from song_requests where session_id=s.id and created_at>now()-interval '1 minute')>=3 then raise exception 'Please give your musician a moment before another request.'; end if;
   insert into song_requests(session_id,title,artist) values(s.id,trim(p_payload->>'title'),coalesce(p_payload->>'artist',''));
  when 'request_update' then
   if me<>s.musician_id then raise exception 'Only the musician can update a request.'; end if;
   select * into req from song_requests where session_id=s.id and status in ('pending','accepted') for update;
   new_status:=p_payload->>'status';
   if req.id is null or not ((req.status='pending' and new_status in ('accepted','declined')) or (req.status='accepted' and new_status='completed')) then raise exception 'Invalid request transition.'; end if;
   update song_requests set status=new_status,suggestion=nullif(p_payload->>'suggestion','') where id=req.id;
  else raise exception 'Unknown action.';
 end case;
 return jsonb_build_object('saved',true);
end $$;

-- Configure this as Supabase Auth's Before User Created hook before enabling signup.
create function public.encore_before_user_created(event jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare iv invitations%rowtype; user_email text:=lower(event->'user'->>'email');
begin
 select * into iv from invitations where lower(email)=user_email and claimed_by is null and expires_at>now() order by created_at desc limit 1;
 if iv.id is null then return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','A current Encore invitation is required.')); end if;
 if iv.cohort<>'18+' and not exists(select 1 from guardian_consents c join eligibility e on e.user_id=c.guardian_id where c.guardian_id=iv.guardian_id and lower(c.teen_email)=user_email and c.verified and c.granted and e.cohort='18+' and e.verified_until>now() and not e.restricted) then
  return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Verified guardian approval is required first.'));
 end if;
 return '{}';
end $$;
revoke all on function public.encore_before_user_created(jsonb) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='supabase_auth_admin') then
  grant execute on function public.encore_before_user_created(jsonb) to supabase_auth_admin;
 end if;
end $$;

-- Default deny: user writes go through the reviewed RPC, never direct table updates.
do $$ declare t text; begin
 foreach t in array array['profiles','eligibility','moderators','launch_settings','invitations','guardian_consents','queue_entries','sessions','messages','song_requests','applause','follows','blocks','reports','moderation_audit','media_teardown','deletion_requests'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
 end loop;
end $$;
grant usage on schema public to authenticated;
grant select on public.profiles,public.eligibility,public.sessions,public.messages,public.song_requests,public.follows,public.guardian_consents to authenticated;
create policy profile_visibility on public.profiles for select to authenticated using(id=auth.uid() or public.same_cohort(auth.uid(),id));
create policy own_eligibility on public.eligibility for select to authenticated using(user_id=auth.uid());
create policy member_sessions on public.sessions for select to authenticated using(public.in_session(id,auth.uid()));
create policy member_messages on public.messages for select to authenticated using(public.in_session(session_id,auth.uid()) and created_at>now()-interval '24 hours');
create policy member_requests on public.song_requests for select to authenticated using(public.in_session(session_id,auth.uid()));
create policy own_follows on public.follows for select to authenticated using(follower_id=auth.uid() and public.same_cohort(follower_id,musician_id));
create policy own_consent on public.guardian_consents for select to authenticated using(guardian_id=auth.uid());
-- Public functions otherwise inherit PUBLIC execute. Explicitly lock every helper down.
revoke all on function public.encore_sweep(),public.end_encore_session(uuid,text),public.encore_action(text,jsonb),public.is_moderator(uuid),public.staffed(),public.identity_allowed(uuid),public.is_eligible(uuid),public.same_cohort(uuid,uuid),public.in_session(uuid,uuid) from public,anon,authenticated;
grant execute on function public.encore_action(text,jsonb),public.same_cohort(uuid,uuid),public.in_session(uuid,uuid) to authenticated;
grant execute on function public.encore_sweep() to service_role;
grant all on all tables in schema public to service_role;
-- Optional private postgres_changes; no anonymous broadcasts or public topics.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.sessions,public.messages,public.song_requests;
 end if;
end $$;
