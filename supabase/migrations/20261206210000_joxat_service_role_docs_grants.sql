-- Edge Functions (didit-start, didit-webhook, schedule-scan) använder service_role. BYPASSRLS räcker inte utan tabellrättigheter.
grant select, insert, update, delete on table public.docs to service_role;
