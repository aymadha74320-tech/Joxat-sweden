-- Test av team: bara admin skapar team, kunden kan inte röra priset, fel part kan inte godkänna. Rullas alltid tillbaka.
do $$
declare
  u1 uuid := '11111111-1111-4111-8111-111111111111';   -- kund
  u2 uuid := '22222222-2222-4222-8222-222222222222';   -- teamledare
  u3 uuid := '33333333-3333-4333-8333-333333333333';   -- utomstående
  out text := ''; ok int := 0; bad int := 0; j jsonb; n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into docs(path, data) values ('teams/T1', jsonb_build_object('name', 'X', 'leader', u2, 'members', jsonb_build_array(u2)));
    bad := bad + 1; out := out || E'\n✗ 1 joxare kunde skapa team';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 1 joxare kan inte skapa team'; end;
  execute 'reset role';
  insert into docs(path, data) values ('teams/T1', jsonb_build_object('name', 'Testteam', 'leader', u2, 'rate', 300, 'members', jsonb_build_array(u2)));
  insert into docs(path, data) values ('teamok/T1', '{"ok":true,"fee":0.12}');
  insert into docs(path, data) values ('teams/T2', jsonb_build_object('name', 'Ej godkänt', 'leader', u2, 'rate', 300, 'members', jsonb_build_array(u2)));
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into docs(path, data) values ('teamok/T2', '{"ok":true}'); bad := bad + 1; out := out || E'\n✗ 2 ledaren godkände sig själv';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 2 bara admin godkänner team'; end;
  update docs set data = data || '{"rate":320}' where path = 'teams/T1'; get diagnostics n = row_count;
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 3 ledaren kan ändra sitt team'; else bad := bad + 1; out := out || E'\n✗ 3'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  update docs set data = data || '{"rate":1}' where path = 'teams/T1'; get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 4 utomstående kan inte ändra teamet'; else bad := bad + 1; out := out || E'\n✗ 4'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  begin insert into docs(path, data) values ('teamreq/R0', jsonb_build_object('tid', 'T2', 'customerId', u1, 'leader', u2, 'status', 'open'));
    bad := bad + 1; out := out || E'\n✗ 5 förfrågan till ej godkänt team'; exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 5 ingen förfrågan till ej godkänt team'; end;
  insert into docs(path, data) values ('teamreq/R1', jsonb_build_object('tid', 'T1', 'customerId', u1, 'leader', u2, 'status', 'open', 'desc', 'Städa', 'msgs', '[]'::jsonb));
  ok := ok + 1; out := out || E'\n✓ 6 kunden kan skicka förfrågan till godkänt team';
  begin update docs set data = data || '{"offer":{"price":1}}' where path = 'teamreq/R1'; bad := bad + 1; out := out || E'\n✗ 7 kunden satte pris';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 7 kunden kan inte sätta pris'; end;
  begin update docs set data = data || '{"status":"accepted"}' where path = 'teamreq/R1'; bad := bad + 1; out := out || E'\n✗ 8 godkände utan förslag';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 8 kan inte godkänna utan prisförslag'; end;
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  select count(*) into n from docs where path = 'teamreq/R1';
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 9 utomstående ser inte förfrågan'; else bad := bad + 1; out := out || E'\n✗ 9'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  update docs set data = data || '{"offer":{"price":900},"status":"offered"}' where path = 'teamreq/R1'; get diagnostics n = row_count;
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 10 ledaren lämnar prisförslag'; else bad := bad + 1; out := out || E'\n✗ 10'; end if;
  begin update docs set data = data || '{"status":"accepted"}' where path = 'teamreq/R1'; bad := bad + 1; out := out || E'\n✗ 11 ledaren godkände åt kunden';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 11 ledaren kan inte godkänna åt kunden'; end;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  begin update docs set data = data || '{"offer":{"price":1},"status":"accepted"}' where path = 'teamreq/R1'; bad := bad + 1; out := out || E'\n✗ 12 kunden ändrade priset vid godkännande';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 12 kunden kan inte ändra priset vid godkännande'; end;
  update docs set data = data || '{"status":"accepted"}' where path = 'teamreq/R1'; get diagnostics n = row_count;
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 13 kunden godkänner förslaget'; else bad := bad + 1; out := out || E'\n✗ 13'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  begin update docs set data = data || '{"offer":{"price":9999}}' where path = 'teamreq/R1'; bad := bad + 1; out := out || E'\n✗ 14 pris ändrat efter godkännande';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 14 priset låst efter godkännande'; end;
  execute 'reset role';
  raise exception 'TESTRESULTAT: % ok, % fel%', ok, bad, out;
end $$;
