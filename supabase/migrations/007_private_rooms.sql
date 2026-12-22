-- A code reserves a private two-person lobby, not a media room or a public queue slot.
alter table public.sessions add column is_private boolean not null default false;
create table public.private_rooms(
 id uuid primary key default gen_random_uuid(),code text not null unique check(code ~ '^[A-F0-9]{12}$'),
 host_id uuid not null references public.profiles(id),role text not null check(role in('musician','listener')),
 cohort text not null check(cohort in('13-15','16-17','18+')),created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '15 minutes',host_seen_at timestamptz not null default now(),
 closed_at timestamptz,guest_id uuid references public.profiles(id),session_id uuid references public.sessions(id),
 check((guest_id is null)=(session_id is null)),check(guest_id is null or guest_id<>host_id)
);
create unique index private_rooms_one_waiting_host on public.private_rooms(host_id) where closed_at is null and session_id is null;
create index private_rooms_host_created on public.private_rooms(host_id,created_at);
create index private_rooms_waiting on public.private_rooms(expires_at,host_seen_at) where closed_at is null and session_id is null;
create table public.private_room_attempts(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),created_at timestamptz not null default now());
create index private_room_attempts_actor_time on public.private_room_attempts(user_id,created_at);
do $$ declare t text; begin
 foreach t in array array['private_rooms','private_room_attempts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;

create function public.encore_private_sweep() returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 -- Bounded maintenance keeps recent cancelled and failed records for at least a day.
 update private_rooms set closed_at=now() where id in(
  select r.id from private_rooms r where r.closed_at is null and r.session_id is null
  and (r.expires_at<=now() or r.host_seen_at<=now()-interval '90 seconds' or not public.is_eligible(r.host_id)
   or r.cohort is distinct from(select e.cohort from eligibility e where e.user_id=r.host_id))
  order by r.created_at limit 200 for update skip locked
 );
 delete from private_room_attempts where id in(select id from private_room_attempts where created_at<now()-interval '1 day' order by created_at limit 200);
 delete from private_rooms where id in(select id from private_rooms where created_at<now()-interval '1 day' and closed_at is not null order by created_at limit 200);
end $$;
revoke all on function public.encore_private_sweep() from public,anon,authenticated;

alter function public.encore_sweep() rename to encore_sweep_public;
revoke all on function public.encore_sweep_public() from public,anon,authenticated;
create function public.encore_sweep() returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.encore_sweep_public();
 perform public.encore_private_sweep();
end $$;
revoke all on function public.encore_sweep() from public,anon,authenticated;
grant execute on function public.encore_sweep() to service_role;

alter function public.encore_action(text,jsonb) rename to encore_action_public_signup;
revoke all on function public.encore_action_public_signup(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 me uuid:=auth.uid();r private_rooms%rowtype;s sessions%rowtype;result jsonb;room jsonb;guest_role text;new_code text;
 unavailable text:='This private room code is unavailable. Ask your friend for a new code.';
begin
 if me is null then raise exception 'Sign in to continue.';end if;
 if p_action in('private_create','private_join','private_check','private_cancel','queue_join','snapshot') then
  -- Shared with public matching and age declaration; one actor cannot enter two rooms.
  perform pg_advisory_xact_lock(719031);
  perform public.encore_private_sweep();
  -- The caller's state must be correct even when maintenance has more than one batch to drain.
  update private_rooms lobby set closed_at=now() where host_id=me and closed_at is null and session_id is null
   and (expires_at<=now() or host_seen_at<=now()-interval '90 seconds' or not public.is_eligible(me)
    or lobby.cohort is distinct from(select e.cohort from eligibility e where e.user_id=me));
 end if;
 if p_action='private_cancel' then
  update private_rooms set closed_at=now() where host_id=me and closed_at is null and session_id is null;
  return '{"cancelled":true}';
 end if;
 if p_action='private_create' then
  perform public.encore_sweep();
  if not public.is_eligible(me) or not exists(select 1 from profiles where id=me) then return jsonb_build_object('error','Your account is not eligible to create a private room.');end if;
  if exists(select 1 from queue_entries where user_id=me) or exists(select 1 from sessions where ended_at is null and me in(musician_id,listener_id)) then return jsonb_build_object('error','Leave your queue or room before creating a private room.');end if;
  if exists(select 1 from media_teardown t join sessions ss on ss.id=t.session_id where me in(ss.musician_id,ss.listener_id) and t.completed_at is null) then return jsonb_build_object('error','Your previous room is still closing. Try again in a moment.');end if;
  select * into r from private_rooms where host_id=me and closed_at is null and session_id is null for update;
  if r.id is not null then return jsonb_build_object('code',r.code,'expires_at',r.expires_at,'role',r.role);end if;
  if jsonb_typeof(p_payload->'role') is distinct from 'string' or p_payload->>'role' not in('musician','listener') then return jsonb_build_object('error','Choose whether to perform or listen.');end if;
  if (select count(*) from private_rooms where host_id=me and created_at>now()-interval '10 minutes')>=5 then return jsonb_build_object('error','Please wait before creating another private room.');end if;
  if (select count(*) from sessions where ended_at is null)>=(select capacity from launch_settings where id=1) then return jsonb_build_object('error','The community is at capacity. Please try again shortly.');end if;
  loop
   new_code:=upper(left(replace(gen_random_uuid()::text,'-',''),12));
   insert into private_rooms(code,host_id,role,cohort) select new_code,me,p_payload->>'role',cohort from eligibility where user_id=me on conflict(code) do nothing returning * into r;
   exit when r.id is not null;
  end loop;
  return jsonb_build_object('code',r.code,'expires_at',r.expires_at,'role',r.role);
 end if;
 if p_action in('private_check','private_join') then
  if (select count(*) from private_room_attempts where user_id=me and created_at>now()-interval '10 minutes')>=10 then return jsonb_build_object('error','Too many code attempts. Please wait ten minutes before trying again.');end if;
  if p_action='private_join' then perform public.encore_sweep();end if;
  if jsonb_typeof(p_payload->'code')='string' and p_payload->>'code' ~ '^[A-F0-9]{12}$' then
   select * into r from private_rooms where code=p_payload->>'code' for update;
  end if;
  -- Membership retry is allowed only for the original guest while the same session is live.
  if r.guest_id=me and p_action='private_join' and public.is_eligible(me) and public.is_eligible(r.host_id) and public.same_cohort(me,r.host_id) then
   select * into s from sessions where id=r.session_id and ended_at is null and me in(musician_id,listener_id);
   if s.id is not null then return jsonb_build_object('session_id',s.id,'role',case when me=s.musician_id then 'musician' else 'listener' end);end if;
  end if;
  if r.id is null or r.host_id=me or r.closed_at is not null or r.session_id is not null or r.expires_at<=now() or r.host_seen_at<=now()-interval '90 seconds'
   or not public.is_eligible(me) or not public.is_eligible(r.host_id) or not public.same_cohort(me,r.host_id)
   or not exists(select 1 from profiles where id=me)
   or r.cohort is distinct from(select cohort from eligibility where user_id=r.host_id)
   or exists(select 1 from queue_entries where user_id in(me,r.host_id))
   or exists(select 1 from private_rooms where host_id=me and closed_at is null and session_id is null)
   or exists(select 1 from sessions where ended_at is null and (me in(musician_id,listener_id) or r.host_id in(musician_id,listener_id)))
   or exists(select 1 from media_teardown t join sessions ss on ss.id=t.session_id where t.completed_at is null and (me in(ss.musician_id,ss.listener_id) or r.host_id in(ss.musician_id,ss.listener_id)))
   or (select count(*) from sessions where ended_at is null)>=(select capacity from launch_settings where id=1)
  then
   -- Return rather than raise: an exception would roll the persisted guess counter back.
   insert into private_room_attempts(user_id) values(me);
   return jsonb_build_object('error',unavailable);
  end if;
  guest_role:=case when r.role='musician' then 'listener' else 'musician' end;
  if p_action='private_check' then return jsonb_build_object('role',guest_role,'expires_at',r.expires_at);end if;
  insert into sessions(musician_id,listener_id,cohort,is_private) values(case when r.role='musician' then r.host_id else me end,case when r.role='listener' then r.host_id else me end,r.cohort,true) returning * into s;
  update private_rooms set guest_id=me,session_id=s.id,closed_at=now() where id=r.id;
  return jsonb_build_object('session_id',s.id,'role',guest_role);
 end if;
 if p_action='queue_join' and exists(select 1 from private_rooms where host_id=me and closed_at is null and session_id is null) then raise exception 'Cancel your private room before joining the public queue.';end if;
 result:=public.encore_action_public_signup(p_action,p_payload);
 if p_action<>'snapshot' then return result;end if;
 update private_rooms set host_seen_at=now() where host_id=me and closed_at is null and session_id is null and expires_at>now() and host_seen_at>now()-interval '90 seconds';
 select jsonb_build_object('code',code,'expires_at',expires_at,'role',role) into room from private_rooms where host_id=me and closed_at is null and session_id is null;
 return result||jsonb_build_object('private_room',room);
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
