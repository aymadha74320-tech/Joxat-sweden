-- Skolschemasystemet – lov: edge-funktionen lov-sync hämtar Växjö kommuns skollov en gång om året (1 juli kl 05:17 UTC) och sparar dem i docs: config/lov.
-- config/* kan läsas av alla inloggade och skrivas av admin (joxat_can); funktionen skriver med service_role.
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.unschedule('joxat-lov-sync') where exists (select 1 from cron.job where jobname = 'joxat-lov-sync');
select cron.schedule('joxat-lov-sync', '17 5 1 7 *', $$select net.http_post(url := 'https://nkdbfssulryhhuiihfff.supabase.co/functions/v1/lov-sync', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 30000)$$);
