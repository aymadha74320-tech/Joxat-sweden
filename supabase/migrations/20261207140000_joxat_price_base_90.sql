-- Joxat Sweden – grundpriset sänks från 100 till 90 kr/h.
--   timpris = 90 kr + 5 kr per bra kundomdöme (4–5 stjärnor), högst 200 kr/h
-- Redan bokade jobb behåller sitt pris (priset låses vid bokning).

create or replace function public.joxat_worker_rate(wid text) returns int
language sql stable security definer set search_path = public as $$
  select least(200, 90 + 5 * count(*)::int)
  from public.docs
  where parent = 'reviews'
    and data->>'to' = wid
    and data->>'role' = 'kund'
    and (data->>'stars')::numeric >= 4;
$$;
revoke execute on function public.joxat_worker_rate(text) from public, anon, authenticated;
