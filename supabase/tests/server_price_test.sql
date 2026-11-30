-- Test av steg 2 (serverpris, ombokning, omdömen). Rullas alltid tillbaka.
do $$
declare
  u1 uuid := '11111111-1111-4111-8111-111111111111';   -- kund
  u2 uuid := '22222222-2222-4222-8222-222222222222';   -- ryckare 1
  u4 uuid := '44444444-4444-4444-8444-444444444444';   -- ryckare 2
  out text := ''; ok int := 0; bad int := 0; n int; j jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into docs(path, data) values ('listings/P1', jsonb_build_object('customerId', u1, 'status', 'open', 'workerId', null, 'dur', 2,
    'pay', jsonb_build_object('price', 1, 'fee', 0, 'payout', 1)));
  select data into j from docs where path = 'listings/P1';
  if j ? 'pay' then bad := bad + 1; out := out || E'\n✗ 1 pris gick att sätta vid skapande'; else ok := ok + 1; out := out || E'\n✓ 1 pris kan inte sättas när annonsen skapas'; end if;
  perform joxat_update('listings/P1', jsonb_build_object('workerId', u2, 'status', 'booked',
    'pay', jsonb_build_object('rate', 1, 'price', 2, 'fee', 0, 'payout', 2)));
  select data into j from docs where path = 'listings/P1';
  if (j#>>'{pay,price}')::int = 280 and (j#>>'{pay,fee}')::int = 42 and (j#>>'{pay,payout}')::int = 238 and j#>>'{pay,ref}' = 'JXP1'
    then ok := ok + 1; out := out || E'\n✓ 2 servern räknar priset: 140 kr × 2 h = 280, avgift 42, ryckaren 238';
    else bad := bad + 1; out := out || E'\n✗ 2 fel pris ' || coalesce(j->>'pay', 'null'); end if;
  -- ryckaren avbokar, kunden bokar en annan
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  perform joxat_update('listings/P1', jsonb_build_object('status', 'open', 'workerId', null, 'codeHashC', null, 'codeStep', 0));
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  begin
    perform joxat_update('listings/P1', jsonb_build_object('workerId', u4, 'status', 'booked',
      'pay', jsonb_build_object('rate', 140, 'price', 280, 'fee', 42, 'payout', 238)));
    select data into j from docs where path = 'listings/P1';
    if j->>'workerId' = u4::text and (j#>>'{pay,price}')::int = 280 then ok := ok + 1; out := out || E'\n✓ 3 ombokning efter avbokning fungerar och får nytt serverpris';
    else bad := bad + 1; out := out || E'\n✗ 3 ombokning ' || j::text; end if;
  exception when others then bad := bad + 1; out := out || E'\n✗ 3 ombokning stoppades: ' || sqlerrm; end;
  begin
    perform joxat_update('listings/P1', jsonb_build_object('pay', jsonb_build_object('price', 10, 'fee', 0, 'payout', 10)));
    bad := bad + 1; out := out || E'\n✗ 4 låst pris ändrades';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 4 priset är låst medan ryckaren är bokad'; end;
  -- omdömen
  execute 'reset role';
  update docs set data = data || '{"status":"done"}' where path = 'listings/P1';   -- som servern
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into docs(path, data) values ('reviews/P1_kund', jsonb_build_object('listingId', 'P1', 'from', u1, 'to', u2, 'role', 'kund', 'stars', 5));
    bad := bad + 1; out := out || E'\n✗ 5 omdöme om fel person tilläts';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 5 omdöme om någon annan än den som gjorde jobbet nekas'; end;
  begin
    insert into docs(path, data) values ('reviews/P1_kund', jsonb_build_object('listingId', 'P1', 'from', u1, 'to', u4, 'role', 'kund', 'stars', 9));
    bad := bad + 1; out := out || E'\n✗ 6 9 stjärnor tilläts';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 6 betyg utanför 1–5 nekas'; end;
  insert into docs(path, data) values ('reviews/P1_kund', jsonb_build_object('listingId', 'P1', 'from', u1, 'to', u4, 'role', 'kund', 'stars', 5));
  ok := ok + 1; out := out || E'\n✓ 7 riktigt omdöme sparas';
  begin
    perform private.joxat_can('listings/P1', 'read', '{}'::jsonb);
    ok := ok + 1; out := out || E'\n✓ 8 behörighetsfunktionen finns i schemat private (inte publikt API)';
  exception when others then bad := bad + 1; out := out || E'\n✗ 8 ' || sqlerrm; end;
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'joxat_can';
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 9 joxat_can är borta ur public'; else bad := bad + 1; out := out || E'\n✗ 9 joxat_can finns kvar i public'; end if;
  execute 'reset role';
  raise exception 'TESTRESULTAT: % ok, % fel%', ok, bad, out;
end $$;
