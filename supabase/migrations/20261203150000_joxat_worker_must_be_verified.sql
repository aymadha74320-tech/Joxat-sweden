-- En joxare kan inte visa intresse eller bokas förrän både skola och ID är verifierade av Joxat.
create or replace function private.joxat_worker_ok(w text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (data->>'idVerified')::boolean and (data->>'schoolVerified')::boolean
                   from public.docs where path = 'verifications/' || w), false);
$$;
revoke all on function private.joxat_worker_ok(text) from public, anon;

create or replace function private.joxat_can(p text, kind text, d jsonb)
 returns boolean language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  s   text[] := string_to_array(p, '/');
  n   int := array_length(s, 1);
  uid text := auth.uid()::text;
  adm boolean;
  lst jsonb;
begin
  if uid is null then return false; end if;
  adm := public.is_admin();
  if s[1] = 'data' then
    return n = 4 and s[2] = 'users' and s[3] = uid;
  end if;
  if s[1] in ('workers', 'customers') and n = 2 then
    return kind = 'read' or s[2] = uid or adm;
  end if;
  if s[1] in ('idchecks', 'cprivate') and n = 2 then
    return s[2] = uid or adm;
  end if;
  if s[1] in ('tickets', 'photos', 'payreports', 'payoutreq') and n = 4 and s[3] = 'items' then
    return s[2] = uid or adm;
  end if;
  if s[1] in ('paid', 'payouts', 'verifications', 'blocks', 'config') and n = 2 then
    return kind = 'read' or adm;
  end if;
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
  if s[1] = 'lsecret' and n = 2 then
    if adm then return true; end if;
    lst := public.joxat_doc('listings/' || s[2]);
    return kind = 'read' and (lst->>'customerId' = uid or lst->>'workerId' = uid);
  end if;
  if s[1] = 'interests' and n = 2 then
    if adm then return true; end if;
    if right(s[2], length(uid) + 1) = '_' || uid then
      if kind in ('insert', 'update') and coalesce(d->>'state', '') in ('interested', 'waitlist') then
        return private.joxat_worker_ok(uid);
      end if;
      return true;
    end if;
    lst := public.joxat_doc('listings/' || split_part(s[2], '_', 1));
    if lst->>'customerId' = uid then
      return kind in ('read', 'update');
    end if;
    return false;
  end if;
  if s[1] = 'reviews' and n = 2 then
    if kind = 'read' or adm then return true; end if;
    if kind <> 'insert' then return false; end if;
    lst := public.joxat_doc('listings/' || split_part(s[2], '_', 1));
    if lst is null or lst->>'status' not in ('approved', 'done') then return false; end if;
    if d->>'from' is distinct from uid or d->>'listingId' is distinct from split_part(s[2], '_', 1)
       or d->>'role' is distinct from split_part(s[2], '_', 2)
       or coalesce(d->>'stars', '') !~ '^[1-5]$' then
      return false;
    end if;
    return (split_part(s[2], '_', 2) = 'kund' and lst->>'customerId' = uid and d->>'to' = lst->>'workerId')
        or (split_part(s[2], '_', 2) in ('joxare', 'ryckare') and lst->>'workerId' = uid and d->>'to' = lst->>'customerId');
  end if;
  if s[1] = 'notifications' and n = 2 then
    if adm then return true; end if;
    if kind = 'insert' then return d ? 'to'; end if;
    return d->>'to' = uid;
  end if;
  if s[1] = 'chats' and n = 4 and s[3] = 'msgs' then
    if adm then return kind = 'read'; end if;
    if not public.joxat_party(s[2]) then return false; end if;
    if kind = 'read' then return true; end if;
    return kind = 'insert' and d->>'from' = uid;
  end if;
  return false;
end;
$function$;
revoke execute on function private.joxat_can(text, text, jsonb) from public, anon;

-- Kunden kan inte boka en joxare som inte är verifierad.
create or replace function public.joxat_worker_verified_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare w text := new.data->>'workerId';
begin
  if regexp_replace(new.path, '/[^/]+$', '') <> 'listings' then return new; end if;
  if auth.uid() is null or public.is_admin() then return new; end if;
  if coalesce(w, '') <> '' and w is distinct from (case when tg_op = 'UPDATE' then old.data->>'workerId' end)
     and not private.joxat_worker_ok(w) then
    raise exception 'Joxaren är inte verifierad än och kan inte bokas.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists docs_listing_worker_guard on public.docs;
create trigger docs_listing_worker_guard before insert or update on public.docs
  for each row when (new.path like 'listings/%') execute function public.joxat_worker_verified_guard();
