-- Test av importen (steg 4). Rullas alltid tillbaka.
do $$
declare
  ad uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  nu uuid := '55555555-5555-4555-8555-555555555555';
  old text := 'claudeOldUid12345';
  out text := ''; ok int := 0; bad int := 0; n int; j jsonb; r jsonb;
  payload jsonb := jsonb_build_object('format', 'joxat-export', 'version', 1,
    'docs', jsonb_build_array(
      jsonb_build_object('path', 'workers/' || 'claudeOldUid12345', 'data', jsonb_build_object('firstName', 'Test')),
      jsonb_build_object('path', 'listings/IMP1', 'data', jsonb_build_object('customerId', 'claudeOldUid12345', 'status', 'open', 'address', 'Testgatan 1', 'codeHashC', repeat('a', 64))),
      jsonb_build_object('path', 'data/users/x/codes', 'data', jsonb_build_object('a', 1)),
      jsonb_build_object('path', '../evil', 'data', jsonb_build_object('a', 1))),
    'accounts', jsonb_build_array(jsonb_build_object('uid', 'claudeOldUid12345', 'email', 'Ny@Exempel.se')));
begin
  -- adminkontot kan redan finnas i databasen; då används dess id (is_admin går på användar-id)
  if not exists (select 1 from auth.users where email = 'aymad.ha74320@gmail.com') then
    insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
      values (ad, 'aymad.ha74320@gmail.com', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  end if;
  select id into ad from auth.users where email = 'aymad.ha74320@gmail.com';
  perform set_config('request.jwt.claims', json_build_object('sub', nu, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    r := joxat_import(payload);
    bad := bad + 1; out := out || E'\n✗ 1 vanlig användare kunde importera';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 1 bara admin kan importera'; end;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  r := joxat_import(payload);
  if (r->>'docs')::int = 2 and (r->>'accounts')::int = 1 then ok := ok + 1; out := out || E'\n✓ 2 import: 2 dokument, 1 konto (privata data och ogiltiga sökvägar hoppas över)'; else bad := bad + 1; out := out || E'\n✗ 2 ' || r::text; end if;
  execute 'reset role';
  select data into j from docs where path = 'listings/IMP1';
  if not (j ? 'address') and j->'codeHashC' = 'true'::jsonb then ok := ok + 1; out := out || E'\n✓ 3 importerad adress och kodhash hamnar på skyddade platser'; else bad := bad + 1; out := out || E'\n✗ 3 ' || j::text; end if;
  select count(*) into n from uid_claims where email = 'ny@exempel.se';
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 4 kontot finns inte än: kopplingen sparas'; else bad := bad + 1; out := out || E'\n✗ 4'; end if;
  -- användaren skapar konto och bekräftar e-posten
  insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
    values (nu, 'ny@exempel.se', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  select count(*) into n from docs where path = 'workers/' || nu;
  select data into j from docs where path = 'listings/IMP1';
  if n = 1 and j->>'customerId' = nu::text then ok := ok + 1; out := out || E'\n✓ 5 vid bekräftat konto flyttas profil och annonser till det nya kontot'; else bad := bad + 1; out := out || E'\n✗ 5 n=' || n || ' ' || j::text; end if;
  select count(*) into n from docs where path like '%' || old || '%' or data::text like '%' || old || '%';
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 6 inga spår av det gamla id:t finns kvar'; else bad := bad + 1; out := out || E'\n✗ 6 ' || n; end if;
  select count(*) into n from uid_claims;
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 7 kopplingen tas bort när den är gjord'; else bad := bad + 1; out := out || E'\n✗ 7'; end if;
  raise exception 'TESTRESULTAT: % ok, % fel%', ok, bad, out;
end $$;
