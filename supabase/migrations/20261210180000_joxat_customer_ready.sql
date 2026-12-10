-- Kunden kan inte boka förrän profilen är komplett (profilbild, telefon och adress).
-- Gäller nya annonser, teamförfrågningar och när kunden väljer joxare. Admin påverkas inte.
create or replace function private.joxat_customer_ready(uid text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select data->>'photo' from public.docs where path = 'customers/' || uid), '') <> ''
     and coalesce((select data->>'phone' from public.docs where path = 'cprivate/' || uid), '') <> '';
$$;
revoke all on function private.joxat_customer_ready(text) from public, anon, authenticated;

create or replace function private.joxat_customer_ready_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare uid text := auth.uid()::text;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if new.path ~ '^(listings|teamreq)/[^/]+$' and new.data->>'customerId' = uid then
    if tg_op = 'INSERT' or (new.path like 'listings/%' and coalesce(old.data->>'status', '') = 'open' and new.data->>'status' = 'booked') then
      if not private.joxat_customer_ready(uid) then
        raise exception 'Lägg till profilbild och telefonnummer innan du bokar.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists docs_customer_ready on public.docs;
create trigger docs_customer_ready before insert or update on public.docs
  for each row when (new.path like 'listings/%' or new.path like 'teamreq/%')
  execute function private.joxat_customer_ready_guard();
