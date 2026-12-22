alter table public.profiles add column username text;
alter table public.profiles add constraint profiles_username_format check(username is null or (username ~ '^[a-z][a-z0-9_]{2,19}$' and username not in('admin','administrator','support','moderator','system','encore')));
create unique index profiles_username_unique on public.profiles(username) where username is not null;
create function public.encore_username_available(p_username text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select p_username ~ '^[a-z][a-z0-9_]{2,19}$' and p_username not in('admin','administrator','support','moderator','system','encore') and not exists(select 1 from profiles where username=p_username)
$$;
revoke all on function public.encore_username_available(text) from public,anon,authenticated;
grant execute on function public.encore_username_available(text) to service_role;
alter function public.encore_action(text,jsonb) rename to encore_action_receipts;
revoke all on function public.encore_action_receipts(text,jsonb) from public,anon,authenticated;
create function public.encore_action(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid:=auth.uid(); handle text; result jsonb;
begin
 if me is null then raise exception 'Sign in to continue.'; end if;
 if p_action in('invite_claim','profile_save') and p_payload ? 'username' then
  handle:=lower(regexp_replace(trim(p_payload->>'username'),'^@',''));
  if handle is null or handle !~ '^[a-z][a-z0-9_]{2,19}$' or handle in('admin','administrator','support','moderator','system','encore') then raise exception 'Choose a valid username: 3–20 letters, numbers or underscores, starting with a letter.'; end if;
 elsif p_action='invite_claim' and not exists(select 1 from profiles where id=me) then raise exception 'Choose a unique username on the sign-in page first.';
 end if;
 result:=public.encore_action_receipts(p_action,p_payload);
 if handle is not null then
  begin
   update profiles set username=handle where id=me;
  exception when unique_violation then raise exception 'That username is taken. Choose another.';
  end;
 end if;
 return result;
end $$;
revoke all on function public.encore_action(text,jsonb) from public,anon;
grant execute on function public.encore_action(text,jsonb) to authenticated,service_role;
