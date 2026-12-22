create table public.delivery_receipts(
 id uuid primary key, session_id uuid not null references public.sessions(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 kind text not null, delivered_at timestamptz, created_at timestamptz not null default now()
);
create index delivery_recipient_pending on public.delivery_receipts(recipient_id,created_at) where delivered_at is null;
create index delivery_sender on public.delivery_receipts(sender_id,created_at);
alter table public.delivery_receipts enable row level security;
revoke all on public.delivery_receipts from public,anon,authenticated;
grant all on public.delivery_receipts to service_role;
alter function public.encore_action(text,jsonb) rename to encore_action_core;
revoke all on function public.encore_action_core(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid(); result jsonb; inbox jsonb; eid uuid; prior delivery_receipts%rowtype; s sessions%rowtype;
begin
 if me is null then raise exception 'Sign in to continue.'; end if;
 if p_action='ack_events' then
  if jsonb_typeof(p_payload->'ids')<>'array' or jsonb_array_length(p_payload->'ids')>100 then raise exception 'Invalid acknowledgement.'; end if;
  update delivery_receipts set delivered_at=now() where recipient_id=me and delivered_at is null and id in(select value::uuid from jsonb_array_elements_text(p_payload->'ids'));
  return '{"saved":true}';
 end if;
 if p_action='snapshot' then
  delete from delivery_receipts where created_at<now()-interval '24 hours';
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'session_id',session_id,'kind',kind)),'[]') into inbox from(select id,session_id,kind from delivery_receipts where recipient_id=me and delivered_at is null order by created_at limit 100) pending;
  result:=public.encore_action_core(p_action,p_payload);
  return result||jsonb_build_object('receipts_in',(select coalesce(jsonb_agg(event->'id'),'[]') from jsonb_array_elements(inbox) event where event->>'kind'='applause' or event->>'session_id'=result#>>'{session,id}'),'receipts_delivered',(select coalesce(jsonb_agg(id),'[]') from delivery_receipts where sender_id=me and delivered_at is not null));
 end if;
 if p_action in ('chat','request_create','request_update','applause') and p_payload ? 'client_event_id' then
  eid:=(p_payload->>'client_event_id')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(eid::text,0));
  select * into prior from delivery_receipts where id=eid;
  if found then
   if prior.sender_id<>me then raise exception 'Invalid event.'; end if;
   return jsonb_build_object('saved',true,'delivery_id',eid);
  end if;
  result:=public.encore_action_core(p_action,p_payload);
  select * into s from sessions where id=(p_payload->>'session_id')::uuid and me in(musician_id,listener_id);
  if not found then raise exception 'Session membership is required.'; end if;
  insert into delivery_receipts(id,session_id,sender_id,recipient_id,kind) values(eid,s.id,me,case when me=s.musician_id then s.listener_id else s.musician_id end,p_action);
  return result||jsonb_build_object('delivery_id',eid);
 end if;
 return public.encore_action_core(p_action,p_payload);
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
