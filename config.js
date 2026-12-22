// From Supabase: Project Settings -> API. The anon/publishable key is meant to be public.
// NEVER put the service_role / secret key here.
window.CONFIG = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_KEY: process.env.SUPABASE_KEY,
};
