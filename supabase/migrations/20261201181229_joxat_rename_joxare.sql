-- Byt namn: ryckare → joxare i databasfunktionerna (felmeddelanden och rollnamn).
-- Omdömen med rollen "ryckare" från före bytet godkänns fortfarande.
do $$
declare r record; src text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.prosrc ilike '%ryckar%' loop
    src := pg_get_functiondef(r.oid);
    src := replace(replace(src, 'Ryckar', 'Joxar'), 'ryckar', 'joxar');
    src := replace(src, $q$split_part(s[2], '_', 2) = 'joxare'$q$, $q$split_part(s[2], '_', 2) in ('joxare', 'ryckare')$q$);
    execute src;
  end loop;
end $$;
