-- Prissättning efter verklig tid.
--   listing.billing = 'time' (fast bokad tid, priset sätts vid bokning som förut)
--   listing.billing = 'job'  (kunden uppskattar tiden, men betalar för tiden joxaren faktiskt arbetar, minst 1 timme)
-- Vid 'job' sätter servern slutpriset när kunden godkänner avslut (joxat_finalize_price),
-- utifrån startedAt och endReqAt. Priset vid bokning är bara en preliminär uppskattning.

do $m$
declare def text;
begin
  -- annonsskyddet: priset får ändras av servern själv (rpc-flaggan) men aldrig direkt av klienten
  select pg_get_functiondef('public.joxat_listing_guard()'::regprocedure) into def;
  if position('and not rpc and d->''pay''' in def) = 0 then
    def := replace(def, 'and d->''pay'' is distinct from o->''pay''', 'and not rpc and d->''pay'' is distinct from o->''pay''');
    if position('and not rpc and d->''pay''' in def) = 0 then raise exception 'guard-funktionen hade oväntad form'; end if;
    execute def;
  end if;
  select pg_get_functiondef('public.joxat_listing_price()'::regprocedure) into def;
  if position('joxat.rpc' in def) = 0 then
    def := replace(def, 'if auth.uid() is null or public.is_admin() then return new; end if;',
      'if auth.uid() is null or public.is_admin() or coalesce(current_setting(''joxat.rpc'', true), '''') = ''1'' then return new; end if;');
    if position('joxat.rpc' in def) = 0 then raise exception 'pris-funktionen hade oväntad form'; end if;
    execute def;
  end if;
end $m$;

create or replace function public.joxat_finalize_price(lid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid  text := auth.uid()::text;
  x    jsonb;
  mins int;
  rate int;
  price int;
  fee  int;
  pay  jsonb;
begin
  if uid is null then raise exception 'Inte inloggad.' using errcode = '42501'; end if;
  select data into x from public.docs where path = 'listings/' || lid for update;
  if x is null then raise exception 'Jobbet finns inte.' using errcode = 'P0002'; end if;
  if x->>'customerId' <> uid then raise exception 'Bara kunden kan godkänna slutpriset.' using errcode = '42501'; end if;
  if x->>'billing' is distinct from 'job' then return x->'pay'; end if;
  if (x->'pay'->>'final')::boolean is true then return x->'pay'; end if;
  if x->>'status' <> 'awaiting' then raise exception 'Jobbet väntar inte på avslut.' using errcode = '22023'; end if;
  if x->>'startedAt' is null then raise exception 'Jobbet har inte startat.' using errcode = '22023'; end if;
  mins := greatest(60, ceil((coalesce((x->>'endReqAt')::numeric, extract(epoch from now()) * 1000) - (x->>'startedAt')::numeric) / 60000.0)::int);
  rate := (x->'pay'->>'rate')::int;
  price := round(rate * mins / 60.0);
  fee := round(price * 0.15);
  pay := (x->'pay') || jsonb_build_object('price', price, 'fee', fee, 'payout', price - fee, 'minutes', mins, 'final', true);
  perform set_config('joxat.rpc', '1', true);
  update public.docs set data = jsonb_set(data, '{pay}', pay) where path = 'listings/' || lid;
  perform set_config('joxat.rpc', '', true);
  return pay;
end;
$$;
grant execute on function public.joxat_finalize_price(text) to authenticated;
