-- Hela efternamnet flyttas från den publika profilen (som alla inloggade kan läsa) till den privata delen.
-- Den publika profilen behåller bara första bokstaven, så att appen kan visa "Anna B.".
-- Kunder: cprivate/<uid>.lastName  ·  Joxare: idchecks/<uid>.lastName
insert into public.docs (path, data)
select 'cprivate/' || c.id, jsonb_build_object('lastName', c.data->>'lastName')
from public.docs c
where c.parent = 'customers' and length(coalesce(c.data->>'lastName', '')) > 1
on conflict (path) do update set data = public.docs.data || jsonb_build_object('lastName', excluded.data->>'lastName');

insert into public.docs (path, data)
select 'idchecks/' || w.id, jsonb_build_object('lastName', w.data->>'lastName')
from public.docs w
where w.parent = 'workers' and length(coalesce(w.data->>'lastName', '')) > 1
on conflict (path) do update set data = public.docs.data || jsonb_build_object('lastName', excluded.data->>'lastName');

update public.docs
set data = jsonb_set(data, '{lastName}', to_jsonb(upper(left(data->>'lastName', 1))))
where parent in ('customers', 'workers') and length(coalesce(data->>'lastName', '')) > 1;
