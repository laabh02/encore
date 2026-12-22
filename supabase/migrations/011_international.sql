-- International country/territory eligibility with a local birthday boundary.
-- Existing members retain their India-local review boundary; public_join explicitly defaults new legacy clients to UTC.
alter table public.eligibility add column time_zone text not null default 'Asia/Kolkata';
-- Only the backfill uses India time. Future unselected locations stay unselected.
alter table public.eligibility alter column time_zone set default 'UTC';
alter table public.eligibility alter column country set default '';
create function public.encore_valid_country(p_country text) returns boolean language sql immutable as $$
 select coalesce(p_country=any(array['AD','AE','AF','AG','AI','AL','AM','AO','AQ','AR','AS','AT','AU','AW','AX','AZ','BA','BB','BD','BE','BF','BG','BH','BI','BJ','BL','BM','BN','BO','BQ','BR','BS','BT','BV','BW','BY','BZ','CA','CC','CD','CF','CG','CH','CI','CK','CL','CM','CN','CO','CR','CU','CV','CW','CX','CY','CZ','DE','DJ','DK','DM','DO','DZ','EC','EE','EG','EH','ER','ES','ET','FI','FJ','FK','FM','FO','FR','GA','GB','GD','GE','GF','GG','GH','GI','GL','GM','GN','GP','GQ','GR','GS','GT','GU','GW','GY','HK','HM','HN','HR','HT','HU','ID','IE','IL','IM','IN','IO','IQ','IR','IS','IT','JE','JM','JO','JP','KE','KG','KH','KI','KM','KN','KP','KR','KW','KY','KZ','LA','LB','LC','LI','LK','LR','LS','LT','LU','LV','LY','MA','MC','MD','ME','MF','MG','MH','MK','ML','MM','MN','MO','MP','MQ','MR','MS','MT','MU','MV','MW','MX','MY','MZ','NA','NC','NE','NF','NG','NI','NL','NO','NP','NR','NU','NZ','OM','PA','PE','PF','PG','PH','PK','PL','PM','PN','PR','PS','PT','PW','PY','QA','RE','RO','RS','RU','RW','SA','SB','SC','SD','SE','SG','SH','SI','SJ','SK','SL','SM','SN','SO','SR','SS','ST','SV','SX','SY','SZ','TC','TD','TF','TG','TH','TJ','TK','TL','TM','TN','TO','TR','TT','TV','TW','TZ','UA','UG','UM','US','UY','UZ','VA','VC','VE','VG','VI','VN','VU','WF','WS','YE','YT','ZA','ZM','ZW']),false)
$$;
revoke all on function public.encore_valid_country(text) from public,anon,authenticated;
grant execute on function public.encore_valid_country(text) to service_role;
create or replace function public.identity_allowed(p_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from eligibility e where e.user_id=p_id and e.cohort is not null and public.encore_valid_country(e.country) and not e.restricted and e.verified_until>now()
 and not exists(select 1 from deletion_requests d where d.user_id=p_id)
 and (e.access_source='self_declared' or e.cohort='18+' or exists(select 1 from guardian_consents c join auth.users u on lower(u.email)=lower(c.teen_email) join eligibility g on g.user_id=c.guardian_id where u.id=p_id and c.granted and c.verified and g.cohort='18+' and g.verified_until>now() and not g.restricted)))
$$;
create or replace function public.encore_action_public_signup(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid(); e eligibility%rowtype; result jsonb; readiness jsonb; handle text; name text; birth date; today date; member_zone text; selected_country text; age_group text; valid_until timestamptz; public_access boolean;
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
  if e.access_source='reviewed' and public.encore_valid_country(e.country) and e.cohort is not null and e.verified_until>now() and exists(select 1 from profiles where id=me) then return '{"joined":true,"already_joined":true}'; end if;
  if exists(select 1 from queue_entries where user_id=me) or exists(select 1 from sessions where ended_at is null and me in(musician_id,listener_id)) then raise exception 'Leave your queue or room before updating your age details.'; end if;
  if e.access_source='self_declared' and e.cohort is not null and e.verified_until>now() and exists(select 1 from profiles where id=me) then return '{"joined":true,"already_joined":true}'; end if;
  selected_country:=p_payload->>'country';
  if not public.encore_valid_country(selected_country) then raise exception 'Choose a valid country or region.';end if;
  if not(p_payload ? 'time_zone') then member_zone:='UTC';
  elsif jsonb_typeof(p_payload->'time_zone') is distinct from 'string' or length(p_payload->>'time_zone')>100 or p_payload->>'time_zone' !~ '^[A-Za-z][A-Za-z0-9_+./-]*$' then raise exception 'Choose a valid time zone.';
  else select tz.name into member_zone from pg_timezone_names tz where lower(tz.name)=lower(p_payload->>'time_zone') limit 1;end if;
  if member_zone is null then raise exception 'Choose a valid time zone.';end if;
  today:=(now() at time zone member_zone)::date;
  if p_payload->'accept_rules' is distinct from 'true'::jsonb then raise exception 'Accept the community rules to join.'; end if;
  -- A current reviewed member with an unknown location selects only location here.
  -- Keep their reviewed cohort, review reference and exact review expiry unchanged.
  if e.access_source='reviewed' and e.cohort is not null and e.verified_until>now() and exists(select 1 from profiles where id=me) then
   update eligibility set country=selected_country,time_zone=member_zone,updated_at=now() where user_id=me;
   return '{"joined":true,"already_joined":true}';
  end if;
  if jsonb_typeof(p_payload->'birth_date') is distinct from 'string' or (p_payload->>'birth_date') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter a valid birth date.'; end if;
  begin birth:=(p_payload->>'birth_date')::date; exception when others then raise exception 'Enter a valid birth date.'; end;
  if birth>today or (birth+interval '13 years')::date>today or birth<(today-interval '120 years')::date then raise exception 'Enter a valid birth date; you must be at least 13 to join.'; end if;
  age_group:=case when (birth+interval '16 years')::date>today then '13-15' when (birth+interval '18 years')::date>today then '16-17' else '18+' end;
  valid_until:=now()+interval '1 year';
  if age_group<>'18+' then valid_until:=least(valid_until,(birth+make_interval(years=>case when age_group='13-15' then 16 else 18 end))::timestamp at time zone member_zone); end if;
  if jsonb_typeof(p_payload->'username') is distinct from 'string' then raise exception 'Choose a valid username.'; end if;
  handle:=lower(regexp_replace(trim(p_payload->>'username'),'^@',''));
  if handle !~ '^[a-z][a-z0-9_]{2,19}$' or handle in('admin','administrator','support','moderator','system','encore') then raise exception 'Choose a valid username: 3–20 letters, numbers or underscores, starting with a letter.'; end if;
  if jsonb_typeof(p_payload->'display_name') is distinct from 'string' then raise exception 'Choose a display name.'; end if;
  name:=trim(p_payload->>'display_name');
  if length(name) not between 1 and 60 then raise exception 'Use a display name between 1 and 60 characters.'; end if;
  begin
   insert into profiles(id,username,display_name) values(me,handle,name) on conflict(id) do update set username=excluded.username,display_name=excluded.display_name;
  exception when unique_violation then raise exception 'That username is taken. Choose another.'; end;
  insert into eligibility(user_id,cohort,country,time_zone,verified_until,access_source) values(me,age_group,selected_country,member_zone,valid_until,'self_declared')
  on conflict(user_id) do update set cohort=excluded.cohort,country=excluded.country,time_zone=excluded.time_zone,verified_until=excluded.verified_until,access_source=excluded.access_source,review_reference=null,updated_at=now();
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
 select jsonb_agg(case when item->>'key'='profile' then item||jsonb_build_object('label','Create your community profile') when item->>'key'='identity' and public_access then item||jsonb_build_object('label','Age group declared') when item->>'key'='country' then item||jsonb_build_object('label','Country or region selected','ready',public.encore_valid_country(e.country)) else item end order by ordinal)
 into readiness from jsonb_array_elements(result->'readiness') with ordinality as rows(item,ordinal)
 where not(public_access and item->>'key' in('guardian','coverage','guardian_process'));
 -- Keep the original snapshot; replace only the public onboarding/readiness view.
 return result||jsonb_build_object('readiness',readiness,'public_onboarding_required',
  not coalesce(e.restricted,false) and not exists(select 1 from deletion_requests where user_id=me)
  and (not exists(select 1 from profiles where id=me) or e.user_id is null or not public.encore_valid_country(e.country) or e.cohort is null or coalesce(e.verified_until<=now(),true)));
end $$;

-- Keep the inner signup route inaccessible; the latest actor-scoped RPC still owns access.
revoke all on function public.encore_action_public_signup(text,jsonb) from public,anon,authenticated;
