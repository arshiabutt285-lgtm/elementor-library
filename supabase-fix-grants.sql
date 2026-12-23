-- Fix: permission denied for table sections/profiles (missing GRANTs)
-- Run once in Supabase Dashboard > SQL Editor. Safe to re-run.
grant select, insert, update, delete on public.sections to authenticated;
grant select, update on public.profiles to authenticated;
grant execute on function public.my_role() to authenticated, anon;
grant execute on function public.is_team() to authenticated, anon;
grant execute on function public.is_admin() to authenticated, anon;
