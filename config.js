// From Supabase: Project Settings -> API. The anon/publishable key is meant to be public.
// NEVER put the service_role / secret key here.
window.CONFIG = {
  SUPABASE_URL: env.SUPABASE_URL,
  SUPABASE_KEY: env.SUPABASE_KEY,
};
