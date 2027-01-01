/* Joxat Sweden – publik klientkonfiguration för Supabase.
   Bara projektets adress och den publika nyckeln (publishable key). Den får synas i webbläsaren:
   all åtkomst styrs av databasens RLS-regler. Lägg aldrig service_role-nyckeln här. */
window.JOXAT_CONFIG = {
  url: 'https://nkdbfssulryhhuiihfff.supabase.co',
  key: 'sb_publishable_52IhwWxw2exT5vmS01GCzA_IdMP3NBj',
  bucket: 'uploads',
  // Robotskydd vid inloggning (Cloudflare Turnstile). Publik nyckel; den hemliga ligger bara i Supabase.
  turnstile: '0x4AAAAAAHMYX6hKWDpvFenn'
};
