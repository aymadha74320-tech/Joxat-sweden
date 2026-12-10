-- Integritet: betalningar (paid) och utbetalningar (payouts) var läsbara för alla inloggade.
-- Nu ser bara de inblandade (kund, joxare/teamledare) och admin dem.
-- Dessutom: notiser bara mellan personer som har något ihop, och utloggade får inte anropa två interna funktioner.
-- Notiser: man får bara skicka till någon man har ett jobb, en intresseanmälan, en teamförfrågan eller ett team med.
-- (Tidigare kunde vem som helst skicka valfri text till vem som helst, t.ex. falska betalningsuppmaningar.)
create or replace function private.joxat_can_notify(sender text, rcpt text) returns boolean
language sql stable security definer set search_path to 'public' as $n$
  select sender = rcpt
    or exists (select 1 from public.docs where parent = 'listings'
               and ((data->>'customerId' = sender and data->>'workerId' = rcpt) or (data->>'workerId' = sender and data->>'customerId' = rcpt)))
    or exists (select 1 from public.docs where parent = 'interests'
               and ((data->>'workerId' = sender and data->>'customerId' = rcpt) or (data->>'customerId' = sender and data->>'workerId' = rcpt)))
    or exists (select 1 from public.docs where parent = 'teamreq'
               and ((data->>'customerId' = sender and data->>'leader' = rcpt) or (data->>'leader' = sender and data->>'customerId' = rcpt)))
    or exists (select 1 from public.docs where parent = 'teams'
               and ((data->>'leader' = sender and coalesce(data->'members', '[]'::jsonb) ? rcpt) or (data->>'leader' = rcpt and coalesce(data->'members', '[]'::jsonb) ? sender)));
$n$;
revoke all on function private.joxat_can_notify(text, text) from public, anon, authenticated;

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
  -- betalningar: bara kunden, joxaren (eller teamledaren) och admin ser dem
  if s[1] = 'paid' and n = 2 then
    if adm then return true; end if;
    return kind = 'read' and (d->>'customerId' = uid or d->>'workerId' = uid);
  end if;
  if s[1] = 'payouts' and n = 2 then
    if adm then return true; end if;
    return kind = 'read' and (d->>'workerId' = uid
      or (coalesce(d->>'tid', '') <> '' and public.joxat_doc('teams/' || (d->>'tid'))->>'leader' = uid));
  end if;
  if s[1] in ('verifications', 'blocks', 'config', 'teamok') and n = 2 then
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

  if s[1] = 'teampay' and n = 2 then
    if adm then return true; end if;
    return kind = 'read' and public.joxat_doc('teams/' || s[2])->>'leader' = uid;
  end if;
  if s[1] = 'teampayreq' and n = 2 then
    if adm then return true; end if;
    tm := public.joxat_doc('teams/' || s[2]);
    if tm is null or tm->>'leader' <> uid then return false; end if;
    if kind in ('insert', 'update') then
      return coalesce((public.joxat_doc('teamok/' || s[2]))->>'ok', '') = 'true';
    end if;
    return true;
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
    if kind = 'insert' then return d ? 'to' and length(coalesce(d->>'text', '')) <= 400 and private.joxat_can_notify(uid, d->>'to'); end if;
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


revoke execute on function public.joxat_finalize_price(text) from anon, public;
grant execute on function public.joxat_finalize_price(text) to authenticated;
revoke execute on function public.joxat_worker_verified_guard() from anon, public;
