-- Test av prissättning efter verklig tid. Rullas alltid tillbaka.
do $$
declare
  u1 uuid := '11111111-1111-4111-8111-111111111111';   -- kund
  u2 uuid := '22222222-2222-4222-8222-222222222222';   -- joxare
  out text := ''; ok int := 0; bad int := 0; j jsonb; r jsonb; t bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  insert into docs(path, data) values ('verifications/' || u2, '{"idVerified":true,"schoolVerified":true}');
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into docs(path, data) values ('listings/B1', jsonb_build_object('customerId', u1, 'status', 'open', 'workerId', null, 'dur', 2, 'billing', 'job'));
  perform joxat_update('listings/B1', jsonb_build_object('workerId', u2, 'status', 'booked'));
  select data into j from docs where path = 'listings/B1';
  if (j#>>'{pay,price}')::int = 180 then ok := ok + 1; out := out || E'\n✓ 1 preliminärt pris vid bokning (2 h × 90)'; else bad := bad + 1; out := out || E'\n✗ 1 ' || j::text; end if;
  execute 'reset role';
  update docs set data = data || jsonb_build_object('status', 'awaiting', 'startedAt', t - 6000000, 'endReqAt', t - 600000) where path = 'listings/B1';  -- 90 min
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform joxat_finalize_price('B1'); bad := bad + 1; out := out || E'\n✗ 2 joxaren kunde sätta slutpris';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 2 bara kunden kan godkänna slutpriset'; end;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  begin perform joxat_update('listings/B1', jsonb_build_object('pay', jsonb_build_object('price', 1)));
    select data into j from docs where path = 'listings/B1';
    if (j#>>'{pay,price}')::int = 180 then ok := ok + 1; out := out || E'\n✓ 3 klienten kan inte ändra priset direkt'; else bad := bad + 1; out := out || E'\n✗ 3 ' || j::text; end if;
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 3 klienten kan inte ändra priset direkt'; end;
  r := joxat_finalize_price('B1');
  if (r->>'price')::int = 135 and (r->>'minutes')::int = 90 then ok := ok + 1; out := out || E'\n✓ 4 verklig tid ' || (r->>'minutes') || ' min ger ' || (r->>'price') || ' kr';
  else bad := bad + 1; out := out || E'\n✗ 4 ' || r::text; end if;
  select data into j from docs where path = 'listings/B1';
  if (j#>>'{pay,price}')::int = (r->>'price')::int and (j#>>'{pay,final}')::boolean then ok := ok + 1; out := out || E'\n✓ 5 slutpriset sparades'; else bad := bad + 1; out := out || E'\n✗ 5 ' || j::text; end if;
  execute 'reset role';
  raise exception 'TESTRESULTAT: % ok, % fel%', ok, bad, out;
end $$;
