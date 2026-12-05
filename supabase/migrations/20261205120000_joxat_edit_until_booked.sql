-- Kunden får ändra annonsen tills den har blivit ett jobb (en joxare är vald), även om någon visat intresse.
drop trigger if exists docs_listing_edit_guard on public.docs;
drop function if exists public.joxat_listing_edit_guard();
drop function if exists public.joxat_listing_edit_locked(text);
