-- Opt-in journey stages, one bit per actor/stage/UTC day. Organizers receive aggregates only.
create table public.journey_stages(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null default ((now() at time zone 'UTC')::date),
 stage text not null check(stage in('role','signup','devices','queue','connected','completed')),
 primary key(user_id,day,stage)
);
create index journey_stages_day_stage on public.journey_stages(day,stage);
alter table public.journey_stages enable row level security;
revoke all on public.journey_stages from public,anon,authenticated;
grant all on public.journey_stages to service_role;
alter function public.encore_action(text,jsonb) rename to encore_action_before_journey;
revoke all on function public.encore_action_before_journey(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid();result jsonb;today date:=(now() at time zone 'UTC')::date;stages jsonb;
begin
 if me is null then raise exception 'Sign in to continue.';end if;
 if p_action in('journey_sync','journey_clear') then
  if p_payload->>'account_id' is distinct from me::text then raise exception 'The journey account changed. Sign in again before sharing counts.';end if;
  if p_action='journey_clear' then delete from journey_stages where user_id=me;return '{"cleared":true}';end if;
  if p_payload->'opt_in' is distinct from 'true'::jsonb then raise exception 'Explicit opt-in is required to share journey stages.';end if;
  if not exists(select 1 from profiles where id=me) then raise exception 'Create your profile before sharing journey stages.';end if;
  stages:=p_payload->'stages';
  if jsonb_typeof(stages) is distinct from 'array' then raise exception 'Choose an array of journey stages.';end if;
  if jsonb_array_length(stages)>6 then raise exception 'Share at most six stages.';end if;
  if exists(select 1 from jsonb_array_elements(stages) s where jsonb_typeof(s) is distinct from 'string' or s#>>'{}' not in('role','signup','devices','queue','connected','completed')) then raise exception 'Unsupported journey stage.';end if;
  delete from journey_stages where user_id=me and day<today-29;
  insert into journey_stages(user_id,day,stage) select me,today,jsonb_array_elements_text(stages) on conflict do nothing;
  return '{"synced":true}';
 end if;
 result:=public.encore_action_before_journey(p_action,p_payload);
 if p_action='admin_observability' then
  -- Delegation above enforces organizer membership plus aal2. Never return actor rows.
  delete from journey_stages where day<today-29;
  result:=result||jsonb_build_object('journey_funnel',jsonb_build_object(
   'period_start',today-29,'period_end',today+1,
   'participants',(select count(distinct user_id) from journey_stages where day>=today-29 and day<=today),
   'actors_by_stage',(select jsonb_object_agg(stage,actors) from (
    select names.stage,count(distinct j.user_id) actors from unnest(array['role','signup','devices','queue','connected','completed']) names(stage)
    left join journey_stages j on j.stage=names.stage and j.day>=today-29 and j.day<=today group by names.stage
   ) counts)));
 end if;
 return result;
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
-- Routine maintenance bounds retention even when a member never returns.
alter function public.encore_sweep() rename to encore_sweep_before_journey;
revoke all on function public.encore_sweep_before_journey() from public,anon,authenticated;
create function public.encore_sweep() returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.encore_sweep_before_journey();
 delete from journey_stages where (user_id,day,stage) in(select user_id,day,stage from journey_stages where day<(now() at time zone 'UTC')::date-29 order by day limit 1000);
end $$;
revoke all on function public.encore_sweep() from public,anon,authenticated;
grant execute on function public.encore_sweep() to service_role;
