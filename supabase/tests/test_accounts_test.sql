-- Test av testkonton (steg 5). Rullas alltid tillbaka.
do $$
declare
  ad uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  tk uuid := '66666666-6666-4666-8666-666666666666';   -- testkund
  tr uuid := '77777777-7777-4777-8777-777777777777';   -- testryckare
  rr uuid := '88888888-8888-4888-8888-888888888888';   -- riktig ryckare
  out text := ''; ok int := 0; bad int := 0; n int; j jsonb; b boolean;
begin
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id) values
    (ad, 'aymad.ha74320@gmail.com', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
    (tk, 'testkund@exempel.se', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
    (tr, 'testryck@exempel.se', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
    (rr, 'riktig@exempel.se', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', tk, 'role', 'authenticated')::text, true);
  begin
    perform joxat_set_tester('testkund@exempel.se', true);
    bad := bad + 1; out := out || E'\n✗ 1 vanlig användare kunde lägga till testkonto';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 1 bara admin kan hantera testkonton'; end;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  perform joxat_set_tester('TestKund@Exempel.se', true);
  perform joxat_set_tester('testryck@exempel.se', true);
  perform joxat_set_tester('ej-registrerad@exempel.se', true);
  select count(*) into n from joxat_testers();
  if n = 4 then ok := ok + 1; out := out || E'\n✓ 2 admin lägger till och listar testkonton'; else bad := bad + 1; out := out || E'\n✗ 2 antal ' || n; end if;
  select count(*) into n from joxat_testers() t where not t.registered;
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 3 listan visar vilka som ännu inte har skapat konto'; else bad := bad + 1; out := out || E'\n✗ 3'; end if;
  perform joxat_set_tester('ej-registrerad@exempel.se', false);
  select count(*) into n from joxat_testers();
  if n = 3 then ok := ok + 1; out := out || E'\n✓ 4 admin tar bort testkonto'; else bad := bad + 1; out := out || E'\n✗ 4'; end if;
  begin
    perform joxat_set_tester('inte en adress', true);
    bad := bad + 1; out := out || E'\n✗ 5 ogiltig adress godtogs';
  exception when others then ok := ok + 1; out := out || E'\n✓ 5 ogiltig e-postadress nekas'; end;
  perform set_config('request.jwt.claims', json_build_object('sub', tk, 'role', 'authenticated')::text, true);
  if joxat_am_tester() then ok := ok + 1; out := out || E'\n✓ 6 testkontot vet att det är testkonto'; else bad := bad + 1; out := out || E'\n✗ 6'; end if;
  -- testjobb: testkund + testryckare
  insert into docs(path, data) values ('listings/T1', jsonb_build_object('customerId', tk, 'status', 'open', 'workerId', null, 'dur', 1));
  perform joxat_update('listings/T1', jsonb_build_object('workerId', tr, 'status', 'booked', 'codeStep', 0));
  perform joxat_update('listings/T1', jsonb_build_object('status', 'verified', 'codeStep', 2));
  select data into j from docs where path = 'listings/T1';
  if (j->>'codeStep')::int = 2 then ok := ok + 1; out := out || E'\n✓ 7 testjobb: kodsteget kan hoppas över'; else bad := bad + 1; out := out || E'\n✗ 7 ' || j::text; end if;
  -- blandat jobb: testkund + riktig ryckare
  insert into docs(path, data) values ('listings/T2', jsonb_build_object('customerId', tk, 'status', 'open', 'workerId', null, 'dur', 1));
  perform joxat_update('listings/T2', jsonb_build_object('workerId', rr, 'status', 'booked', 'codeStep', 0));
  perform joxat_update('listings/T2', jsonb_build_object('status', 'verified', 'codeStep', 2));
  select data into j from docs where path = 'listings/T2';
  if (j->>'codeStep')::int = 0 then ok := ok + 1; out := out || E'\n✓ 8 jobb med riktig ryckare: genvägen nekas'; else bad := bad + 1; out := out || E'\n✗ 8 ' || j::text; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', rr, 'role', 'authenticated')::text, true);
  if not joxat_am_tester() then ok := ok + 1; out := out || E'\n✓ 9 riktigt konto är inte testkonto'; else bad := bad + 1; out := out || E'\n✗ 9'; end if;
  begin
    select count(*) into n from test_accounts;
    bad := bad + 1; out := out || E'\n✗ 10 tabellen gick att läsa';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 10 listan med testkonton kan inte läsas av vanliga användare'; end;
  execute 'reset role';
  raise exception 'TESTRESULTAT: % ok, % fel%', ok, bad, out;
end $$;
