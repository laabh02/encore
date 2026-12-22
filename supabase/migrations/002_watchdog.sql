-- Production-only: enable pg_cron, pg_net and Vault in Supabase first.
-- Add encore_maintenance_url and encore_sweep_secret through the Supabase Vault UI.
-- URL: https://YOUR-PROJECT.supabase.co/functions/v1/encore-maintenance
create extension if not exists pg_cron;
create extension if not exists pg_net;
create function public.encore_watchdog() returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare origin text; secret text;
begin
 perform public.encore_sweep();
 select decrypted_secret into origin from vault.decrypted_secrets where name='encore_maintenance_url' limit 1;
 select decrypted_secret into secret from vault.decrypted_secrets where name='encore_sweep_secret' limit 1;
 if origin is null or secret is null then raise exception 'Configure Encore watchdog Vault secrets before enabling beta access.'; end if;
 perform net.http_post(url:=origin,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),body:='{}'::jsonb,timeout_milliseconds:=8000);
end $$;
revoke all on function public.encore_watchdog() from public,anon,authenticated;
select cron.schedule('encore-watchdog','10 seconds','select public.encore_watchdog()');
