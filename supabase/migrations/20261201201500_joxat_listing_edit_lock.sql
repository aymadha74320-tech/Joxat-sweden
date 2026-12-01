-- Kunden får bara ändra annonsens innehåll medan ingen joxare har visat intresse.
create or replace function public.joxat_listing_edit_locked(v_lid text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.docs
    where path like 'interests/' || v_lid || '\_%' escape '\'
      and data->>'state' in ('interested', 'waitlist'));
$$;
revoke all on function public.joxat_listing_edit_locked(text) from public, anon;

create or replace function public.joxat_listing_edit_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  o jsonb := old.data; d jsonb := new.data; k text;
  v_lid text := regexp_replace(new.path, '^.*/', '');
begin
  if regexp_replace(new.path, '/[^/]+$', '') <> 'listings' then return new; end if;
  if auth.uid() is null or public.is_admin() then return new; end if;
  if coalesce(o->>'status', '') <> 'open' or coalesce(d->>'status', '') <> 'open' then return new; end if;
  foreach k in array array['cat', 'tpl', 'follow', 'desc', 'when', 'startAt', 'dur', 'img'] loop
    if d->k is distinct from o->k then
      if public.joxat_listing_edit_locked(v_lid) then
        raise exception 'Någon har redan visat intresse, så annonsen kan inte ändras.' using errcode = '42501';
      end if;
      exit;
    end if;
  end loop;
  return new;
end; $$;

drop trigger if exists docs_listing_edit_guard on public.docs;
create trigger docs_listing_edit_guard before update on public.docs
  for each row when (old.path like 'listings/%') execute function public.joxat_listing_edit_guard();
