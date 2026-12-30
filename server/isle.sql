-- server/isle.sql — Accès au jeu en ligne (projet Supabase « Enchantia », migration isle_realtime_access, déjà appliquée).
-- Aucune table : l'île ne garde rien. La clé publique du jeu (rôle anon) n'ouvre que la diffusion et la présence des salons « isle:… ».
create policy "isle_listen" on realtime.messages for select to anon
  using ((select realtime.topic()) ~ '^isle:[a-z0-9]{1,12}$' and extension in ('broadcast', 'presence'));
create policy "isle_speak" on realtime.messages for insert to anon
  with check ((select realtime.topic()) ~ '^isle:[a-z0-9]{1,12}$' and extension in ('broadcast', 'presence'));
