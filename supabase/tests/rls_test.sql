-- Säkerhetstest för Joxats schema. Körs i en transaktion som alltid rullas tillbaka:
-- testet avslutas med ett avsiktligt fel som innehåller resultatet.
do $$
declare
  u1 uuid := '11111111-1111-4111-8111-111111111111';   -- kund
  u2 uuid := '22222222-2222-4222-8222-222222222222';   -- joxare
  u3 uuid := '33333333-3333-4333-8333-333333333333';   -- obehörig
  ad uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';   -- admin
  out text := ''; ok int := 0; bad int := 0;
  n int; j jsonb;
begin
  -- adminkontot kan redan finnas i databasen; då används dess id (is_admin går på användar-id)
  if not exists (select 1 from auth.users where email = 'aymad.ha74320@gmail.com') then
    insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
      values (ad, 'aymad.ha74320@gmail.com', now(), 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  end if;
  select id into ad from auth.users where email = 'aymad.ha74320@gmail.com';

  -- hjälp: byt användare
  -- (set_config med is_local=true gäller resten av transaktionen)
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1 kunden skapar annons med adress och portkod
  insert into docs(path, data) values ('listings/L1', jsonb_build_object('customerId', u1, 'status', 'open', 'workerId', null, 'address', 'Storgatan 1', 'instr', 'Portkod 1234', 'desc', 'Klippa gräs', 'dur', 2));
  select data into j from docs where path = 'listings/L1';
  if j ? 'address' or j ? 'instr' then bad := bad + 1; out := out || E'\n✗ 1 adress/instr ligger kvar i annonsen'; else ok := ok + 1; out := out || E'\n✓ 1 adress och portkod flyttade ur annonsen'; end if;
  select count(*) into n from docs where path = 'lsecret/L1';
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 2 kunden kan läsa sitt privata dokument'; else bad := bad + 1; out := out || E'\n✗ 2 kunden ser inte lsecret'; end if;

  -- 3 obehörig
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  select count(*) into n from docs where path = 'lsecret/L1';
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 3 obehörig kan inte läsa adress/portkod'; else bad := bad + 1; out := out || E'\n✗ 3 obehörig läser lsecret'; end if;
  update docs set data = data || '{"status":"done"}' where path = 'listings/L1';
  get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 4 obehörig kan inte ändra annonsen'; else bad := bad + 1; out := out || E'\n✗ 4 obehörig ändrade annonsen'; end if;
  begin
    insert into docs(path, data) values ('listings/L2', jsonb_build_object('customerId', u1, 'status', 'open'));
    bad := bad + 1; out := out || E'\n✗ 5 obehörig skapade annons i annans namn';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 5 kan inte skapa annons i annans namn'; end;
  begin
    insert into docs(path, data) values ('foo/bar', '{}');
    bad := bad + 1; out := out || E'\n✗ 6 okänd sökväg tillåts';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 6 okänd sökväg nekas (roten är stängd)'; end;
  begin
    insert into docs(path, data) values ('interests/L1_' || u2, jsonb_build_object('state', 'interested'));
    bad := bad + 1; out := out || E'\n✗ 7 obehörig skapade intresse åt annan';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 7 kan inte anmäla intresse åt någon annan'; end;
  insert into docs(path, data) values ('notifications/N1', jsonb_build_object('to', u1, 'text', 'hej'));

  -- joxaren
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  insert into docs(path, data) values ('interests/L1_' || u2, jsonb_build_object('state', 'interested'));
  ok := ok + 1; out := out || E'\n✓ 8 joxaren anmäler intresse';
  select count(*) into n from docs where path = 'notifications/N1';
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 9 andras notiser syns inte'; else bad := bad + 1; out := out || E'\n✗ 9 notis synlig för fel person'; end if;

  -- kunden: självbokning och bokning
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  begin
    perform joxat_update('listings/L1', jsonb_build_object('workerId', u1, 'status', 'booked'));
    bad := bad + 1; out := out || E'\n✗ 10 självbokning tillåts';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 10 självbokning stoppas'; end;
  select count(*) into n from docs where path = 'notifications/N1';
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 11 mottagaren ser sin notis'; else bad := bad + 1; out := out || E'\n✗ 11 mottagaren ser inte notisen'; end if;
  perform joxat_update('listings/L1', jsonb_build_object('workerId', u2, 'status', 'booked', 'codeStep', 0, 'attW', 0, 'attC', 0,
    'codeHashC', encode(extensions.digest('joxat:L1:1234', 'sha256'), 'hex'),
    'pay', jsonb_build_object('price', 400, 'fee', 60, 'payout', 340)));
  update docs set data = data || '{"status":"booked"}' where path = 'interests/L1_' || u2;
  get diagnostics n = row_count;
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 12 kunden kan välja joxare och uppdatera intresset'; else bad := bad + 1; out := out || E'\n✗ 12 kunden kunde inte uppdatera intresset'; end if;
  select data into j from docs where path = 'listings/L1';
  if j->'codeHashC' = 'true'::jsonb then ok := ok + 1; out := out || E'\n✓ 13 kodhashen syns inte i annonsen'; else bad := bad + 1; out := out || E'\n✗ 13 kodhash läcker: ' || coalesce(j->>'codeHashC', 'null'); end if;
  begin
    perform joxat_update('listings/L1', jsonb_build_object('pay', jsonb_build_object('price', 1, 'fee', 0, 'payout', 1)));
    bad := bad + 1; out := out || E'\n✗ 14 låst pris kunde ändras';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 14 låst pris kan inte ändras'; end;

  -- joxaren: koder
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  select count(*) into n from docs where path = 'lsecret/L1';
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 15 bokad joxare ser adress och portkod'; else bad := bad + 1; out := out || E'\n✗ 15 bokad joxare ser inte lsecret'; end if;
  perform joxat_update('listings/L1', jsonb_build_object('status', 'arrived', 'codeStep', 1,
    'codeHashW', encode(extensions.digest('joxat:L1:5678', 'sha256'), 'hex')));
  select data into j from docs where path = 'listings/L1';
  if coalesce((j->>'codeStep')::int, 0) = 0 then ok := ok + 1; out := out || E'\n✓ 16 kodsteget kan inte hoppas över'; else bad := bad + 1; out := out || E'\n✗ 16 kodsteg ändrat direkt'; end if;
  j := joxat_verify_code('L1', '0000');
  perform joxat_update('listings/L1', '{"attW":0}');
  select data into j from docs where path = 'listings/L1';
  if (j->>'attW')::int = 1 then ok := ok + 1; out := out || E'\n✓ 17 felförsök räknas och kan inte nollställas'; else bad := bad + 1; out := out || E'\n✗ 17 attW = ' || coalesce(j->>'attW', 'null'); end if;
  j := joxat_verify_code('L1', '1234');
  if (j->>'ok')::boolean then ok := ok + 1; out := out || E'\n✓ 18 rätt kundkod godkänns på servern'; else bad := bad + 1; out := out || E'\n✗ 18 ' || j::text; end if;
  begin
    select count(*) into n from listing_codes;
    bad := bad + 1; out := out || E'\n✗ 18b kodtabellen gick att läsa';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 18b kodtabellen kan inte läsas av klienter'; end;

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  j := joxat_verify_code('L1', '5678');
  select data into j from docs where path = 'listings/L1';
  if j->>'status' = 'verified' then ok := ok + 1; out := out || E'\n✓ 19 kunden verifierar joxarens kod → verifierad'; else bad := bad + 1; out := out || E'\n✗ 19 status ' || coalesce(j->>'status', '?'); end if;
  begin
    insert into docs(path, data) values ('config/app', '{"x":1}');
    bad := bad + 1; out := out || E'\n✗ 20 vanlig användare skrev config';
  exception when insufficient_privilege then ok := ok + 1; out := out || E'\n✓ 20 vanlig användare kan inte skriva inställningar'; end;
  insert into docs(path, data) values ('data/users/' || u1 || '/codes', '{"L1_kund":"1234"}');

  -- admin
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'email', 'aymad.ha74320@gmail.com')::text, true);
  insert into docs(path, data) values ('config/app', '{"x":1}') on conflict (path) do update set data = excluded.data;
  ok := ok + 1; out := out || E'\n✓ 21 admin skriver inställningar';
  select count(*) into n from docs where path like 'data/users/%';
  if n = 0 then ok := ok + 1; out := out || E'\n✓ 22 privata användardata är dolda även för admin'; else bad := bad + 1; out := out || E'\n✗ 22 admin ser privata data'; end if;
  select count(*) into n from docs where path = 'lsecret/L1';
  if n = 1 then ok := ok + 1; out := out || E'\n✓ 23 admin ser annonsens privata uppgifter'; else bad := bad + 1; out := out || E'\n✗ 23 admin ser inte lsecret'; end if;

  execute 'reset role';
  raise exception 'TESTRESULTAT: % ok, % fel%', ok, bad, out;
end $$;
