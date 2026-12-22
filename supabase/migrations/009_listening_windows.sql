-- Performer-published availability is visible only to eligible, same-cohort followers.
create table public.performer_availability(
 id uuid primary key default gen_random_uuid(), performer_id uuid not null references public.profiles(id),
 cohort text not null check(cohort in('13-15','16-17','18+')), title text not null check(length(trim(title)) between 1 and 100),
 starts_at timestamptz not null,ends_at timestamptz not null,cancelled_at timestamptz,created_at timestamptz not null default now(),
 check(ends_at>starts_at and ends_at<=starts_at+interval '8 hours')
);
create index performer_availability_upcoming on public.performer_availability(performer_id,ends_at) where cancelled_at is null;
alter table public.performer_availability enable row level security;
revoke all on public.performer_availability from public,anon,authenticated;
grant all on public.performer_availability to service_role;
alter function public.encore_action(text,jsonb) rename to encore_action_before_windows;
revoke all on function public.encore_action_before_windows(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid();result jsonb;w performer_availability%rowtype;start_time timestamptz;end_time timestamptz;
begin
 if me is null then raise exception 'Sign in to continue.';end if;
 if p_action='availability_cancel' then
  update performer_availability set cancelled_at=now() where id=(p_payload->>'id')::uuid and performer_id=me and cancelled_at is null returning * into w;
  if w.id is null then raise exception 'This availability window is unavailable.';end if;
  return jsonb_build_object('cancelled',true);
 end if;
 if p_action='availability_save' then
  if not public.is_eligible(me) then raise exception 'Your account must be eligible before sharing availability.';end if;
  if jsonb_typeof(p_payload->'title') is distinct from 'string' or length(trim(p_payload->>'title')) not between 1 and 100 then raise exception 'Choose a title of 1 to 100 characters.';end if;
  start_time:=(p_payload->>'starts_at')::timestamptz;end_time:=(p_payload->>'ends_at')::timestamptz;
  if start_time is null or end_time is null or start_time<=now() then raise exception 'Choose a future start time.';end if;
  if start_time>now()+interval '30 days' or end_time>now()+interval '30 days' then raise exception 'Availability must end within thirty days.';end if;
  if end_time<=start_time or end_time>start_time+interval '8 hours' then raise exception 'Choose an end after the start, within eight hours.';end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,918));
  if (select count(*) from performer_availability where performer_id=me and cancelled_at is null and ends_at>now())>=4 then raise exception 'You can share up to four upcoming windows. Cancel one before adding another.';end if;
  insert into performer_availability(performer_id,cohort,title,starts_at,ends_at) select me,cohort,trim(p_payload->>'title'),start_time,end_time from eligibility where user_id=me returning * into w;
  return jsonb_build_object('id',w.id,'saved',true);
 end if;
 result:=public.encore_action_before_windows(p_action,p_payload);
 if p_action='snapshot' then
  result:=result||jsonb_build_object(
   'own_windows',(select coalesce(jsonb_agg(to_jsonb(a)||jsonb_build_object('display_name',p.display_name) order by a.starts_at),'[]') from performer_availability a join profiles p on p.id=a.performer_id where a.performer_id=me and a.cancelled_at is null and a.ends_at>now()),
   'following_windows',(select coalesce(jsonb_agg(to_jsonb(a)||jsonb_build_object('display_name',p.display_name) order by a.starts_at),'[]') from performer_availability a join profiles p on p.id=a.performer_id join follows f on f.musician_id=a.performer_id and f.follower_id=me
    where a.cancelled_at is null and a.ends_at>now() and public.is_eligible(me) and public.is_eligible(a.performer_id) and public.same_cohort(me,a.performer_id)
    and a.cohort=(select cohort from eligibility where user_id=a.performer_id)
    and not exists(select 1 from blocks b where (b.blocker_id=me and b.blocked_id=a.performer_id) or (b.blocker_id=a.performer_id and b.blocked_id=me))));
 end if;
 return result;
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
