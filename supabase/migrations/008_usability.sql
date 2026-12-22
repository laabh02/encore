-- Separate emotional mood and practice comfort from genre; keep cohort/language/block gates.
alter table public.queue_entries add column mood text not null default '' check(mood in('','Calm','Uplifting','Reflective','Energetic'));
alter table public.queue_entries add column beginner boolean not null default false;
alter table public.queue_entries add column welcomes_beginners boolean not null default true;
create or replace function public.encore_action_core(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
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
  if coalesce(p_payload->>'mood','') not in ('','Calm','Uplifting','Reflective','Energetic') then raise exception 'Choose a valid mood.'; end if;
  insert into queue_entries(user_id,role,languages,genres,instruments,broad,mood,beginner,welcomes_beginners) values(me,p_payload->>'role',array(select jsonb_array_elements_text(p_payload->'languages')),array(select jsonb_array_elements_text(coalesce(p_payload->'genres','[]'))),array(select jsonb_array_elements_text(coalesce(p_payload->'instruments','[]'))),coalesce((p_payload->>'broad')::boolean,false),coalesce(p_payload->>'mood',''),coalesce((p_payload->>'beginner')::boolean,false),coalesce((p_payload->>'welcomes_beginners')::boolean,true)) on conflict(user_id) do update set heartbeat_at=now(),broad=excluded.broad;
  select * into q from queue_entries where user_id=me;
  select qe.* into candidate from queue_entries qe join eligibility el on el.user_id=qe.user_id join eligibility mine on mine.user_id=me
   where qe.user_id<>me and qe.role<>q.role and el.cohort=mine.cohort and public.is_eligible(qe.user_id) and qe.languages&&q.languages
   and (q.mood='' or qe.mood='' or q.mood=qe.mood)
   and (case when q.role='musician' then not q.beginner or qe.welcomes_beginners else not qe.beginner or q.welcomes_beginners end)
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
revoke all on function public.encore_action_core(text,jsonb) from public,anon,authenticated;
