-- Team (steg 1): teams/<id>, teamok/<id> (admin: godkänd + avtalad provision), teamreq/<id> (kundens förfrågan med prisförslag och diskussion).
-- joxat_can ersätts i sin helhet (policyerna pekar på funktionen) med nya grenar för teams, teamok och teamreq.
create or replace function private.joxat_can(p text, kind text, d jsonb)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare
  s   text[] := string_to_array(p, '/');
  n   int := array_length(s, 1);
  uid text := auth.uid()::text;
  adm boolean;
  lst jsonb;
  tm  jsonb;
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
  if s[1] in ('paid', 'payouts', 'verifications', 'blocks', 'config', 'teamok') and n = 2 then
    return kind = 'read' or adm;
  end if;

  -- team: alla inloggade läser; admin skapar team, teamledaren ändrar sitt eget (godkännandet ligger i teamok, bara admin)
  if s[1] = 'teams' and n = 2 then
    if adm or kind = 'read' then return true; end if;
    if kind = 'insert' then return false; end if;  -- team skapas bara av admin (joxare mejlar och ansöker)
    if kind = 'update' then return public.joxat_doc(p)->>'leader' = uid and d->>'leader' = uid; end if;
    return false;
  end if;
  -- teamförfrågan: bara kunden, teamledaren och admin
  if s[1] = 'teamreq' and n = 2 then
    if adm then return true; end if;
    if kind = 'insert' then
      tm := public.joxat_doc('teams/' || coalesce(d->>'tid', ''));
      return d->>'customerId' = uid and coalesce(d->>'status', '') = 'open'
             and tm is not null and tm->>'leader' = d->>'leader'
             and coalesce((public.joxat_doc('teamok/' || (d->>'tid')))->>'ok', '') = 'true';
    end if;
    if kind = 'delete' then return false; end if;
    return d->>'customerId' = uid or d->>'leader' = uid;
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
$$;

-- Skydd för teamförfrågningar: kund, team och tilltänkt pris kan inte ändras av fel part.
create or replace function private.joxat_teamreq_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare uid text := auth.uid()::text; o jsonb := old.data; d jsonb := new.data;
begin
  if auth.uid() is null or new.path !~ '^teamreq/[^/]+$' or public.is_admin() then return new; end if;
  if d->'tid' is distinct from o->'tid' or d->'customerId' is distinct from o->'customerId' or d->'leader' is distinct from o->'leader' then
    raise exception 'Förfrågans kund och team kan inte ändras.' using errcode = '42501';
  end if;
  if d->'offer' is distinct from o->'offer' then
    if o->>'leader' <> uid then raise exception 'Bara teamet kan lämna prisförslag.' using errcode = '42501'; end if;
    if o->>'status' = 'accepted' then raise exception 'Förslaget är redan godkänt och kan inte ändras.' using errcode = '42501'; end if;
  end if;
  if d->>'status' is distinct from o->>'status' then
    if d->>'status' in ('accepted', 'declined') and o->>'customerId' <> uid then
      raise exception 'Bara kunden kan godkänna eller avböja.' using errcode = '42501';
    end if;
    if d->>'status' = 'offered' and o->>'leader' <> uid then
      raise exception 'Bara teamet kan lämna prisförslag.' using errcode = '42501';
    end if;
    if d->>'status' = 'accepted' and (d->'offer' is null or d->'offer' = 'null'::jsonb) then
      raise exception 'Det finns inget prisförslag att godkänna.' using errcode = '42501';
    end if;
    if o->>'status' = 'accepted' then raise exception 'Förfrågan är redan godkänd.' using errcode = '42501'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists joxat_teamreq_guard on public.docs;
create trigger joxat_teamreq_guard before update on public.docs
  for each row execute function private.joxat_teamreq_guard();
