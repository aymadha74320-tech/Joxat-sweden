-- Joxat Sweden – steg 4: import av data från Claude-versionen (joxat-export.json).
--
-- Bara admin kan importera. Dokumenten sparas som de är; adress, portinstruktioner och
-- kodhashar flyttas till sina skyddade platser av annonsskyddet. Konton i exporten har
-- Claude-versionens användar-id; de kopplas till Supabase-kontot med samma e-postadress:
--   * finns kontot redan byts id:t ut direkt
--   * annars sparas kopplingen och görs så fort någon skapar konto och bekräftar e-posten
-- Privata användardata (data/users/…) och privata annonsuppgifter (lsecret/…) importeras inte.

create table if not exists public.uid_claims (
  email   text primary key check (email = lower(email)),
  old_uid text not null,
  at      timestamptz not null default now()
);
alter table public.uid_claims enable row level security;   -- ingen klientåtkomst
revoke all on public.uid_claims from anon, authenticated;

-- Byter ut ett gammalt användar-id mot ett nytt i alla dokument (sökväg och innehåll).
-- Id:na är långa slumpade strängar, så en textersättning träffar bara rätt id.
create or replace function public.joxat_apply_claim(p_old text, p_new uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_old is null or length(p_old) < 8 or p_old = p_new::text then return 0; end if;
  -- dokument vars sökväg innehåller id:t: flytta (ta bort ev. tomt dokument på målplatsen först)
  delete from public.docs t using public.docs s
   where s.path like '%' || p_old || '%' and t.path = replace(s.path, p_old, p_new::text);
  update public.docs
     set path = replace(path, p_old, p_new::text),
         data = replace(data::text, p_old, p_new::text)::jsonb
   where path like '%' || p_old || '%' or data::text like '%' || p_old || '%';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.joxat_apply_claim(text, uuid) from public, anon, authenticated;

create or replace function public.joxat_import(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare
  d      jsonb;
  a      jsonb;
  p      text;
  v_email text;
  v_old  text;
  nu     uuid;
  ndocs  int := 0;
  nacc   int := 0;
  nnow   int := 0;
begin
  if not public.is_admin() then
    raise exception 'Bara admin kan importera.' using errcode = '42501';
  end if;
  if payload->>'format' is distinct from 'joxat-export' then
    raise exception 'Filen är inte en Joxat-export.' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(payload->'docs', '[]')) > 5000 then
    raise exception 'För många dokument i filen.' using errcode = '22023';
  end if;

  for d in select * from jsonb_array_elements(coalesce(payload->'docs', '[]')) loop
    p := d->>'path';
    if p is null or jsonb_typeof(d->'data') <> 'object'
       or p !~ '^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*$' or p ~ '(^|/)\.\.?(/|$)'
       or array_length(string_to_array(p, '/'), 1) % 2 <> 0
       or split_part(p, '/', 1) in ('data', 'lsecret') then
      continue;
    end if;
    insert into public.docs (path, data, created_by) values (p, d->'data', auth.uid())
      on conflict (path) do update set data = excluded.data;
    ndocs := ndocs + 1;
  end loop;

  for a in select * from jsonb_array_elements(coalesce(payload->'accounts', '[]')) loop
    v_email := lower(trim(a->>'email')); v_old := a->>'uid';
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_old is null or v_old !~ '^[A-Za-z0-9_-]{8,80}$' then continue; end if;
    select u.id into nu from auth.users u where lower(u.email) = v_email and u.email_confirmed_at is not null;
    if nu is not null then
      perform public.joxat_apply_claim(v_old, nu); nnow := nnow + 1;
    else
      insert into public.uid_claims (email, old_uid) values (v_email, v_old)
        on conflict (email) do update set old_uid = excluded.old_uid, at = now();
    end if;
    nacc := nacc + 1;
  end loop;

  return jsonb_build_object('ok', true, 'docs', ndocs, 'accounts', nacc, 'linkedNow', nnow);
end;
$$;
revoke execute on function public.joxat_import(jsonb) from public, anon;
grant execute on function public.joxat_import(jsonb) to authenticated;   -- funktionen kräver själv admin

-- När ett konto bekräftas: koppla ev. importerad data till det
create or replace function public.joxat_claim_on_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  if new.email_confirmed_at is null or new.email is null then return new; end if;
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null then return new; end if;
  select * into c from public.uid_claims where email = lower(new.email);
  if found then
    perform public.joxat_apply_claim(c.old_uid, new.id);
    delete from public.uid_claims where email = c.email;
  end if;
  return new;
end;
$$;
revoke execute on function public.joxat_claim_on_confirm() from public, anon, authenticated;

drop trigger if exists joxat_claim_on_confirm on auth.users;
create trigger joxat_claim_on_confirm
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.joxat_claim_on_confirm();
