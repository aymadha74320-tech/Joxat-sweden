-- 1) En enda kod: kunden visar sin fyrsiffriga kod, joxaren matar in den. Stämmer den är jobbet verifierat.
--    (Tidigare matade båda in varandras koder i två steg.)
-- 2) joxat_update slår ihop kartan "ph" (före-/efterbilder) i stället för att ersätta den, så att
--    den andra partens bild inte raderar den första partens (annars ombads joxaren ta bild igen).

create or replace function public.joxat_verify_code(lid text, code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  text := auth.uid()::text;
  x    jsonb;
  who  text;
  h    text;
  want text;
  att  int;
  ev   jsonb;
begin
  if uid is null then raise exception 'Inte inloggad.' using errcode = '42501'; end if;
  if code !~ '^\d{4}$' then return jsonb_build_object('ok', false, 'message', 'Koden är fyra siffror.'); end if;
  select data into x from public.docs where path = 'listings/' || lid for update;
  if x is null then return jsonb_build_object('ok', false, 'message', 'Jobbet finns inte.'); end if;
  who := case when x->>'workerId' = uid then 'joxare' when x->>'customerId' = uid then 'kund' end;
  if who is null then raise exception 'Du är inte part i jobbet.' using errcode = '42501'; end if;
  if x->>'status' <> 'arrived' then
    return jsonb_build_object('ok', false, 'message', 'Koden kan bara anges när joxaren är framme.');
  end if;
  if who <> 'joxare' then
    return jsonb_build_object('ok', false, 'message', 'Det är joxaren som matar in kundens kod.');
  end if;
  att := coalesce((x->>'attW')::int, 0);
  if att >= 5 then return jsonb_build_object('ok', false, 'locked', true, 'message', 'För många försök.'); end if;
  h := encode(extensions.digest('joxat:' || lid || ':' || code, 'sha256'), 'hex');
  select lc.hash into want from public.listing_codes lc where lc.lid = joxat_verify_code.lid and lc.role = 'C';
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
  update public.docs set data = data || jsonb_build_object('attW', att + 1) where path = 'listings/' || lid;
  perform set_config('joxat.rpc', '', true);
  return jsonb_build_object('ok', false, 'step', 0, 'locked', att + 1 >= 5, 'message', 'Fel kod.');
end;
$$;

create or replace function public.joxat_update(p text, patch jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if jsonb_typeof(patch) <> 'object' then raise exception 'patch måste vara ett objekt'; end if;
  update public.docs set data =
      (data || patch)
      || case when jsonb_typeof(data->'ph') = 'object' and jsonb_typeof(patch->'ph') = 'object'
              then jsonb_build_object('ph', (data->'ph') || (patch->'ph'))
              else '{}'::jsonb end
    where path = p;
  if not found then
    raise exception 'Dokumentet finns inte eller så saknas behörighet.' using errcode = 'P0002';
  end if;
end;
$$;
