-- Skolschemasystemet – lov är avstängt tills vidare: den årliga körningen av lov-sync tas bort.
-- För att slå på igen: kör archive/skolschemasystemet/lov-sync-cron.sql och deploya archive/skolschemasystemet/lov-sync.ts som lov-sync.
select cron.unschedule('joxat-lov-sync') where exists (select 1 from cron.job where jobname = 'joxat-lov-sync');
