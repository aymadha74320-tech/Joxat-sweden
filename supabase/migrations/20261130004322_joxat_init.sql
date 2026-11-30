-- Joxat Sweden – grundschema för webbversionen på Supabase.
--
-- Appen (app.js) använder en dokumentdatabas med sökvägar som "listings/<id>" och
-- "workers/<uid>". Den lagras här i tabellen public.docs. Varje dokument är en rad.
-- Behörigheterna motsvarar artefaktens regler, men med de säkerhetshål som hittades
-- vid granskningen tilltäppta:
--   * roten är inte längre skrivbar för alla inloggade – okända sökvägar nekas
--   * annonser kan bara skapas av kunden själv och bara ändras av kunden, den bokade
--     ryckaren eller admin; kund-id, pris (efter låsning) och kodfält är skyddade
--   * man kan inte boka sig själv
--   * portinstruktioner och adress ligger i ett privat dokument (lsecret/<id>) som bara
--     kunden, den bokade ryckaren och admin kan läsa
--   * säkerhetskodernas hashar sparas i en tabell som ingen klient kan läsa, och
--     koden kontrolleras på servern med max 5 försök (joxat_verify_code)
--   * notiser kan bara läsas av mottagaren

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------------
create table public.docs (
  path        text primary key,
  parent      text generated always as (regexp_replace(path, '/[^/]+$', '')) stored,
  id          text generated always as (regexp_replace(path, '^.*/', '')) stored,
  data        jsonb not null default '{}'::jsonb,
  created_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  constraint docs_path_ok check (
    length(path) < 500
    and path ~ '^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*$'
    and path !~ '(^|/)\.\.?(/|$)'
    and array_length(string_to_array(path, '/'), 1) % 2 = 0
  ),
  constraint docs_data_object check (jsonb_typeof(data) = 'object')
);
create index docs_parent_idx on public.docs (parent);
comment on table public.docs is 'Joxats dokumentdatabas: en rad per dokument, path = samling/id[/undersamling/id].';

-- Admins anges med e-post. Klienter kan aldrig läsa eller ändra tabellen (RLS utan policyer).
create table public.admins (email text primary key check (email = lower(email)));
insert into public.admins (email) values ('aymad.ha74320@gmail.com');

-- Hashar för säkerhetskoderna. Ingen klient kan läsa dem.
create table public.listing_codes (
  lid   text not null,
  role  text not null check (role in ('C', 'W')),
  hash  text not null,
  primary key (lid, role)
);

alter table public.docs enable row level security;
alter table public.admins enable row level security;
alter table public.listing_codes enable row level security;

-- ---------------------------------------------------------------------------
-- Hjälpfunktioner
-- ---------------------------------------------------------------------------
-- Admin = inloggad användare med bekräftad e-post som finns i admins.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from auth.users u
    join public.admins a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

-- Läser ett dokument utan att RLS står i vägen (används bara inne i andra kontroller).
create or replace function public.joxat_doc(p text) returns jsonb
language sql stable security definer set search_path = public as $$
  select data from public.docs where path = p;
$$;

-- Är den inloggade kund eller bokad ryckare på annonsen?
create or replace function public.joxat_party(lid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select data->>'customerId' = auth.uid()::text or data->>'workerId' = auth.uid()::text
       from public.docs where path = 'listings/' || lid), false);
$$;

-- Behörighetskontroll för ett dokument. kind: read | insert | update | delete.
-- d = dokumentets data (ny data vid insert/update, befintlig vid read/delete).
create or replace function public.joxat_can(p text, kind text, d jsonb) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  s   text[] := string_to_array(p, '/');
  n   int := array_length(s, 1);
  uid text := auth.uid()::text;
  adm boolean;
  lst jsonb;
begin
  if uid is null then return false; end if;
  adm := public.is_admin();

  -- data/users/<uid>/<namn>: privat för användaren, även gentemot admin
  if s[1] = 'data' then
    return n = 4 and s[2] = 'users' and s[3] = uid;
  end if;

  -- offentliga profiler: alla inloggade läser, bara ägaren (eller admin) skriver
  if s[1] in ('workers', 'customers') and n = 2 then
    return kind = 'read' or s[2] = uid or adm;
  end if;

  -- privata uppgifter per användare: ägaren och admin
  if s[1] in ('idchecks', 'cprivate') and n = 2 then
    return s[2] = uid or adm;
  end if;
  if s[1] in ('tickets', 'photos', 'payreports', 'payoutreq') and n = 4 and s[3] = 'items' then
    return s[2] = uid or adm;
  end if;

  -- adminbeslut och inställningar: alla inloggade läser, bara admin skriver
  if s[1] in ('paid', 'payouts', 'verifications', 'blocks', 'config') and n = 2 then
    return kind = 'read' or adm;
  end if;

  -- annonser
  if s[1] = 'listings' and n = 2 then
    if kind = 'read' then return true; end if;
    if adm then return true; end if;
    if kind = 'insert' then
      return d->>'customerId' = uid and coalesce(d->>'status', '') = 'open'
             and (d->'workerId' is null or d->'workerId' = 'null'::jsonb);
    end if;
    lst := public.joxat_doc(p);
    if kind = 'update' then
      return lst->>'customerId' = uid or lst->>'workerId' = uid;
    end if;
    if kind = 'delete' then
      return lst->>'customerId' = uid and lst->>'status' = 'open';
    end if;
    return false;
  end if;

  -- privata annonsuppgifter (adress, portinstruktioner)
  if s[1] = 'lsecret' and n = 2 then
    if adm then return true; end if;
    lst := public.joxat_doc('listings/' || s[2]);
    return kind = 'read' and (lst->>'customerId' = uid or lst->>'workerId' = uid);
    -- ändringar sker bara via annonsen (triggern flyttar adress/instruktioner hit)
  end if;

  -- intresseanmälningar: interests/<lid>_<wid>
  if s[1] = 'interests' and n = 2 then
    if adm then return true; end if;
    if right(s[2], length(uid) + 1) = '_' || uid then return true; end if;  -- ryckarens egen
    lst := public.joxat_doc('listings/' || split_part(s[2], '_', 1));
    if lst->>'customerId' = uid then
      return kind in ('read', 'update');                                -- kunden ser och väljer
    end if;
    return false;
  end if;

  -- omdömen: reviews/<lid>_<roll>, läses av alla, skrivs av parterna i jobbet
  if s[1] = 'reviews' and n = 2 then
    if kind = 'read' or adm then return true; end if;
    if kind <> 'insert' then return false; end if;
    lst := public.joxat_doc('listings/' || split_part(s[2], '_', 1));
    return (split_part(s[2], '_', 2) = 'kund' and lst->>'customerId' = uid)
        or (split_part(s[2], '_', 2) = 'ryckare' and lst->>'workerId' = uid);
  end if;

  -- notiser: bara mottagaren läser och markerar som läst; alla inloggade kan skicka
  if s[1] = 'notifications' and n = 2 then
    if adm then return true; end if;
    if kind = 'insert' then return d ? 'to'; end if;
    return d->>'to' = uid;
  end if;

  -- chatt per jobb: chats/<lid>/msgs/<id>
  if s[1] = 'chats' and n = 4 and s[3] = 'msgs' then
    if adm then return kind = 'read'; end if;
    if not public.joxat_party(s[2]) then return false; end if;
    if kind = 'read' then return true; end if;
    return kind = 'insert' and d->>'from' = uid;
  end if;

  -- allt annat nekas
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS-policyer
-- ---------------------------------------------------------------------------
create policy docs_read on public.docs for select to authenticated
  using (public.joxat_can(path, 'read', data));
create policy docs_insert on public.docs for insert to authenticated
  with check (public.joxat_can(path, 'insert', data));
create policy docs_update on public.docs for update to authenticated
  using (public.joxat_can(path, 'update', data))
  with check (public.joxat_can(path, 'update', data));
create policy docs_delete on public.docs for delete to authenticated
  using (public.joxat_can(path, 'delete', data));

-- ---------------------------------------------------------------------------
-- Skydd för annonser (körs före varje skrivning)
-- ---------------------------------------------------------------------------
create or replace function public.joxat_listing_guard() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  text := auth.uid()::text;
  adm  boolean := public.is_admin();
  v_lid text := regexp_replace(new.path, '^.*/', '');  -- genererade kolumner är inte ifyllda än
  o    jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  d    jsonb := new.data;
  rpc  boolean := coalesce(current_setting('joxat.rpc', true), '') = '1';
  sec  jsonb := '{}'::jsonb;
  k    text;
begin
  if regexp_replace(new.path, '/[^/]+$', '') <> 'listings' then return new; end if;
  if auth.uid() is null then return new; end if;   -- servern själv (migrationer, admin-SQL)

  -- adress och portinstruktioner flyttas till det privata dokumentet lsecret/<id>
  foreach k in array array['address', 'instr'] loop
    if d ? k then sec := sec || jsonb_build_object(k, d->k); d := d - k; end if;
  end loop;
  if sec <> '{}'::jsonb then
    insert into public.docs (path, data, created_by) values ('lsecret/' || v_lid, sec, auth.uid())
    on conflict (path) do update set data = public.docs.data || excluded.data, updated_at = now();
  end if;

  -- kodhashar sparas i listing_codes och ersätts med true i annonsen
  foreach k in array array['codeHashC', 'codeHashW'] loop
    if d ? k then
      if jsonb_typeof(d->k) = 'string' then
        if k = 'codeHashC' and not (adm or o->>'customerId' = uid or (tg_op = 'INSERT')) then
          raise exception 'Bara kunden kan sätta kundens kod.' using errcode = '42501';
        end if;
        if k = 'codeHashW' and not (adm or coalesce(d->>'workerId', o->>'workerId') = uid) then
          raise exception 'Bara den bokade ryckaren kan sätta ryckarens kod.' using errcode = '42501';
        end if;
        insert into public.listing_codes (lid, role, hash)
          values (v_lid, right(k, 1), d->>k)
          on conflict (lid, role) do update set hash = excluded.hash;
        d := jsonb_set(d, array[k], 'true'::jsonb);
      elsif d->k = 'null'::jsonb or d->k = 'false'::jsonb then
        delete from public.listing_codes lc where lc.lid = v_lid and lc.role = right(k, 1);
      else
        d := jsonb_set(d, array[k], coalesce(o->k, 'null'::jsonb));
      end if;
    end if;
  end loop;

  if tg_op = 'UPDATE' and not adm then
    -- kund-id får aldrig ändras
    if d->'customerId' is distinct from o->'customerId' then
      raise exception 'Annonsens kund kan inte ändras.' using errcode = '42501';
    end if;
    -- vald ryckare: bara kunden väljer; ryckaren kan bara avboka sig själv
    if d->'workerId' is distinct from o->'workerId' then
      if o->>'customerId' = uid then
        null;
      elsif o->>'workerId' = uid and (d->'workerId' is null or d->'workerId' = 'null'::jsonb) then
        null;
      else
        raise exception 'Bara kunden kan välja ryckare.' using errcode = '42501';
      end if;
    end if;
    -- priset är låst när det väl är satt
    if o->'pay' is not null and o->'pay' <> 'null'::jsonb and d->'pay' is distinct from o->'pay' then
      raise exception 'Priset är låst och kan inte ändras.' using errcode = '42501';
    end if;
    -- kodsteg och felförsök ändras bara av joxat_verify_code, eller nollställs vid bokning/avbokning
    if not rpc then
      foreach k in array array['codeStep', 'attW', 'attC'] loop
        if d->k is distinct from o->k then
          if (d->>'status') in ('booked', 'open') and (d->k = '0'::jsonb or d->k = 'null'::jsonb) then
            null;
          else
            d := case when o ? k then jsonb_set(d, array[k], o->k) else d - k end;
          end if;
        end if;
      end loop;
    end if;
  end if;

  -- man kan inte boka sig själv
  if d->>'workerId' is not null and d->>'workerId' = d->>'customerId' then
    raise exception 'Du kan inte boka ditt eget jobb.' using errcode = '42501';
  end if;

  new.data := d;
  new.updated_at := now();
  return new;
end;
$$;

create trigger docs_listing_guard before insert or update on public.docs
  for each row execute function public.joxat_listing_guard();

-- Tar bort koder och privata uppgifter när en annons raderas
create or replace function public.joxat_listing_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.parent = 'listings' then
    delete from public.listing_codes where lid = old.id;
    delete from public.docs where path = 'lsecret/' || old.id;
  end if;
  return old;
end;
$$;
create trigger docs_listing_cleanup after delete on public.docs
  for each row execute function public.joxat_listing_cleanup();

-- updated_at för alla dokument
create or replace function public.joxat_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;
create trigger docs_touch before update on public.docs
  for each row execute function public.joxat_touch();

-- ---------------------------------------------------------------------------
-- RPC: uppdatera (slå ihop fält) – körs med anroparens behörighet
-- ---------------------------------------------------------------------------
create or replace function public.joxat_update(p text, patch jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if jsonb_typeof(patch) <> 'object' then raise exception 'patch måste vara ett objekt'; end if;
  update public.docs set data = data || patch where path = p;
  if not found then
    raise exception 'Dokumentet finns inte eller så saknas behörighet.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: kontrollera säkerhetskod på servern
-- Ryckaren anger kundens kod först (steg 0 → 1), sedan kunden ryckarens (1 → 2, verifierad).
-- Max 5 felförsök per part. Returnerar {ok, step, locked, message}.
-- ---------------------------------------------------------------------------
create or replace function public.joxat_verify_code(lid text, code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  text := auth.uid()::text;
  x    jsonb;
  who  text;
  h    text;
  want text;
  att  int;
  step int;
  ev   jsonb;
begin
  if uid is null then raise exception 'Inte inloggad.' using errcode = '42501'; end if;
  if code !~ '^\d{4}$' then return jsonb_build_object('ok', false, 'message', 'Koden är fyra siffror.'); end if;
  select data into x from public.docs where path = 'listings/' || lid for update;
  if x is null then return jsonb_build_object('ok', false, 'message', 'Jobbet finns inte.'); end if;
  who := case when x->>'workerId' = uid then 'ryckare' when x->>'customerId' = uid then 'kund' end;
  if who is null then raise exception 'Du är inte part i jobbet.' using errcode = '42501'; end if;
  if x->>'status' <> 'arrived' then
    return jsonb_build_object('ok', false, 'message', 'Koden kan bara anges när ryckaren är framme.');
  end if;
  step := coalesce((x->>'codeStep')::int, 0);
  h := encode(extensions.digest('joxat:' || lid || ':' || code, 'sha256'), 'hex');

  if who = 'ryckare' then
    if step <> 0 then return jsonb_build_object('ok', false, 'step', step, 'message', 'Kundens kod är redan bekräftad.'); end if;
    att := coalesce((x->>'attW')::int, 0);
    if att >= 5 then return jsonb_build_object('ok', false, 'locked', true, 'message', 'För många försök.'); end if;
    select lc.hash into want from public.listing_codes lc where lc.lid = joxat_verify_code.lid and lc.role = 'C';
    if want is not null and want = h then
      perform set_config('joxat.rpc', '1', true);
      update public.docs set data = data || '{"codeStep":1}'::jsonb where path = 'listings/' || lid;
      perform set_config('joxat.rpc', '', true);
      return jsonb_build_object('ok', true, 'step', 1);
    end if;
    perform set_config('joxat.rpc', '1', true);
    update public.docs set data = data || jsonb_build_object('attW', att + 1) where path = 'listings/' || lid;
    perform set_config('joxat.rpc', '', true);
    return jsonb_build_object('ok', false, 'step', 0, 'locked', att + 1 >= 5, 'message', 'Fel kod.');
  else
    if step <> 1 then return jsonb_build_object('ok', false, 'step', step, 'message', 'Ryckaren måste ange din kod först.'); end if;
    att := coalesce((x->>'attC')::int, 0);
    if att >= 5 then return jsonb_build_object('ok', false, 'locked', true, 'message', 'För många försök.'); end if;
    select lc.hash into want from public.listing_codes lc where lc.lid = joxat_verify_code.lid and lc.role = 'W';
    if want is not null and want = h then
      ev := coalesce(x->'events', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
              'kind', 'verified', 'by', uid, 'at', (extract(epoch from now()) * 1000)::bigint));
      perform set_config('joxat.rpc', '1', true);
      update public.docs set data = data || jsonb_build_object(
          'status', 'verified', 'verifiedAt', (extract(epoch from now()) * 1000)::bigint, 'codeStep', 2, 'events', ev)
        where path = 'listings/' || lid;
      perform set_config('joxat.rpc', '', true);
      return jsonb_build_object('ok', true, 'step', 2);
    end if;
    perform set_config('joxat.rpc', '1', true);
    update public.docs set data = data || jsonb_build_object('attC', att + 1) where path = 'listings/' || lid;
    perform set_config('joxat.rpc', '', true);
    return jsonb_build_object('ok', false, 'step', 1, 'locked', att + 1 >= 5, 'message', 'Fel kod.');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rättigheter
-- ---------------------------------------------------------------------------
revoke all on public.docs, public.admins, public.listing_codes from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
-- joxat_doc och joxat_party läser dokument förbi RLS: bara för interna kontroller.
revoke execute on function public.joxat_doc(text), public.joxat_party(text),
  public.joxat_listing_guard(), public.joxat_listing_cleanup(), public.joxat_touch()
  from public, anon, authenticated;
-- RLS-policyerna körs som den inloggade och anropar joxat_can/is_admin (svarar bara ja/nej).
revoke execute on function public.is_admin(), public.joxat_can(text, text, jsonb),
  public.joxat_update(text, jsonb), public.joxat_verify_code(text, text) from public, anon;
grant execute on function public.is_admin(), public.joxat_can(text, text, jsonb),
  public.joxat_update(text, jsonb), public.joxat_verify_code(text, text) to authenticated;

-- Realtid: klienten får händelser för dokument den får läsa
alter publication supabase_realtime add table public.docs;

-- ---------------------------------------------------------------------------
-- Lagring av uppladdade filer (bilder, CV). Filnamnen är slumpade och oförutsägbara.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', true, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

create policy uploads_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy uploads_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
