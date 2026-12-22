-- Public Google signup stores only a declared age group and its expiry, never DOB.
alter table public.eligibility add column access_source text not null default 'reviewed' check(access_source in('reviewed','self_declared'));

create or replace function public.identity_allowed(p_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from eligibility e where e.user_id=p_id and e.cohort is not null and e.country='IN' and not e.restricted and e.verified_until>now()
 and not exists(select 1 from deletion_requests d where d.user_id=p_id)
 and (e.access_source='self_declared' or e.cohort='18+' or exists(select 1 from guardian_consents c join auth.users u on lower(u.email)=lower(c.teen_email) join eligibility g on g.user_id=c.guardian_id where u.id=p_id and c.granted and c.verified and g.cohort='18+' and g.verified_until>now() and not g.restricted)))
$$;
create or replace function public.is_eligible(p_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select public.identity_allowed(p_id) and exists(select 1 from eligibility e,launch_settings l where e.user_id=p_id and l.id=1 and l.privacy_ready and l.rights_ready and (e.access_source='self_declared' or e.cohort='18+' or (l.guardian_process_ready and public.staffed())))
$$;

create or replace function public.encore_before_user_created(event jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(event->'user'->'app_metadata'->>'provider','')<>'google' or length(trim(coalesce(event->'user'->>'email','')))=0 then
  return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Use a Google account with an email address to join Encore.'));
 end if;
 return '{}';
end $$;

alter function public.encore_action(text,jsonb) rename to encore_action_experience;
revoke all on function public.encore_action_experience(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid(); e eligibility%rowtype; result jsonb; readiness jsonb; handle text; name text; birth date; today date:=(now() at time zone 'Asia/Kolkata')::date; age_group text; valid_until timestamptz; public_access boolean;
begin
 if me is null then raise exception 'Sign in to continue.'; end if;
 if p_action='public_join' then
  -- The same lock as matching prevents a concurrent room/queue reclassification.
  perform pg_advisory_xact_lock(719031);
  perform 1 from auth.users where id=me for update;
  if not found then raise exception 'Sign in to continue.'; end if;
  select * into e from eligibility where user_id=me for update;
  if coalesce(e.restricted,false) or exists(select 1 from deletion_requests where user_id=me) then raise exception 'Account access is restricted or deletion has been requested.'; end if;
  -- Reviewed members keep their existing review, role and profile unchanged.
  if e.access_source='reviewed' and e.cohort is not null and e.verified_until>now() and exists(select 1 from profiles where id=me) then return '{"joined":true,"already_joined":true}'; end if;
  if exists(select 1 from queue_entries where user_id=me) or exists(select 1 from sessions where ended_at is null and me in(musician_id,listener_id)) then raise exception 'Leave your queue or room before updating your age details.'; end if;
  if e.access_source='self_declared' and e.cohort is not null and e.verified_until>now() and exists(select 1 from profiles where id=me) then return '{"joined":true,"already_joined":true}'; end if;
  if p_payload->>'country' is distinct from 'IN' then raise exception 'Encore is currently available in India.'; end if;
  if p_payload->'accept_rules' is distinct from 'true'::jsonb then raise exception 'Accept the community rules to join.'; end if;
  if jsonb_typeof(p_payload->'birth_date') is distinct from 'string' or (p_payload->>'birth_date') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter a valid birth date.'; end if;
  begin birth:=(p_payload->>'birth_date')::date; exception when others then raise exception 'Enter a valid birth date.'; end;
  if birth>today or (birth+interval '13 years')::date>today or birth<(today-interval '120 years')::date then raise exception 'Enter a valid birth date; you must be at least 13 to join.'; end if;
  age_group:=case when (birth+interval '16 years')::date>today then '13-15' when (birth+interval '18 years')::date>today then '16-17' else '18+' end;
  valid_until:=now()+interval '1 year';
  if age_group<>'18+' then valid_until:=least(valid_until,(birth+make_interval(years=>case when age_group='13-15' then 16 else 18 end))::timestamp at time zone 'Asia/Kolkata'); end if;
  if jsonb_typeof(p_payload->'username') is distinct from 'string' then raise exception 'Choose a valid username.'; end if;
  handle:=lower(regexp_replace(trim(p_payload->>'username'),'^@',''));
  if handle !~ '^[a-z][a-z0-9_]{2,19}$' or handle in('admin','administrator','support','moderator','system','encore') then raise exception 'Choose a valid username: 3–20 letters, numbers or underscores, starting with a letter.'; end if;
  if jsonb_typeof(p_payload->'display_name') is distinct from 'string' then raise exception 'Choose a display name.'; end if;
  name:=trim(p_payload->>'display_name');
  if length(name) not between 1 and 60 then raise exception 'Use a display name between 1 and 60 characters.'; end if;
  begin
   insert into profiles(id,username,display_name) values(me,handle,name) on conflict(id) do update set username=excluded.username,display_name=excluded.display_name;
  exception when unique_violation then raise exception 'That username is taken. Choose another.'; end;
  insert into eligibility(user_id,cohort,country,verified_until,access_source) values(me,age_group,'IN',valid_until,'self_declared')
  on conflict(user_id) do update set cohort=excluded.cohort,country=excluded.country,verified_until=excluded.verified_until,access_source=excluded.access_source,review_reference=null,updated_at=now();
  return jsonb_build_object('joined',true,'already_joined',false);
 end if;
 result:=public.encore_action_experience(p_action,p_payload);
 if p_action='admin_verify' then
  -- The inner RPC already enforced organizer membership and MFA.
  update eligibility set access_source='reviewed' where user_id=(p_payload->>'user_id')::uuid;
  perform public.encore_sweep();
 end if;
 if p_action<>'snapshot' then return result; end if;
 select * into e from eligibility where user_id=me;
 public_access:=coalesce(e.access_source='self_declared',false);
 select jsonb_agg(case when item->>'key'='profile' then item||jsonb_build_object('label','Create your community profile') when item->>'key'='identity' and public_access then item||jsonb_build_object('label','Age group declared') when item->>'key'='country' and public_access then item||jsonb_build_object('label','Available in India') else item end order by ordinal)
 into readiness from jsonb_array_elements(result->'readiness') with ordinality as rows(item,ordinal)
 where not(public_access and item->>'key' in('guardian','coverage','guardian_process'));
 -- Keep the original snapshot; replace only the public onboarding/readiness view.
 return result||jsonb_build_object('readiness',readiness,'public_onboarding_required',
  not coalesce(e.restricted,false) and not exists(select 1 from deletion_requests where user_id=me)
  and (not exists(select 1 from profiles where id=me) or e.user_id is null or e.cohort is null or coalesce(e.verified_until<=now(),true)));
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
