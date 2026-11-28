-- Le tabelle che devono parlare in diretta.
--
-- Tre punti dell'applicazione si iscrivono ai cambiamenti — useDeals,
-- useActivities e useNotifications — ma nessuna di queste tabelle era nella
-- pubblicazione: le sottoscrizioni si collegavano e non ricevevano mai
-- niente. È il guasto peggiore da diagnosticare, perché non dà errori:
-- sembra tutto a posto, semplicemente la schermata non si aggiorna mai da
-- sola e uno pensa di aver capito male come funziona.
--
-- Niente `replica identity full`: quei tre agganci non leggono la riga
-- vecchia, invalidano e rileggono. Aggiungerlo raddoppierebbe il traffico
-- del giornale di replica per un dato che nessuno guarda.
do $$
begin
  alter publication supabase_realtime add table public.deals;
exception when duplicate_object then null; end $$;

do $$
begin
  alter publication supabase_realtime add table public.activities;
exception when duplicate_object then null; end $$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;
