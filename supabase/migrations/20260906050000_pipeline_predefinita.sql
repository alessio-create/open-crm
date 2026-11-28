-- La pipeline predefinita, per chi entra e non ne ha nessuna.
--
-- Difetto trovato rigenerando i tipi: due schermate chiamano
-- `seed_default_pipeline` — il bottone "Crea la pipeline" della procedura
-- guidata e quello delle impostazioni — ma quella funzione nel database non
-- esisteva. Veniva dal progetto del template, ed è rimasta fuori quando lo
-- schema è stato ricostruito dai tipi generati (i tipi descrivono le tabelle,
-- non le funzioni). Un cliente appena entrato avrebbe premuto quel bottone e
-- avrebbe ricevuto un errore incomprensibile sulla prima schermata utile.
--
-- Sei stadi, che sono quelli che un'azienda di servizi usa davvero. Il cliente
-- li rinomina o li riordina dalle impostazioni: qui servono solo a non far
-- trovare una lavagna vuota il primo giorno.

create or replace function public.seed_default_pipeline(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  nuova uuid;
begin
  -- Idempotente di proposito: due click sul bottone non fanno due pipeline.
  select id into nuova from public.pipelines order by created_at limit 1;
  if nuova is not null then
    return nuova;
  end if;

  insert into public.pipelines (name, created_by)
  values ('Pipeline commerciale', p_user_id)
  returning id into nuova;

  insert into public.pipeline_stages (pipeline_id, name, color, position)
  values
    (nuova, 'Primo contatto', '#94a3b8', 0),
    (nuova, 'Qualificato',    '#60a5fa', 1),
    (nuova, 'Proposta',       '#a78bfa', 2),
    (nuova, 'Negoziazione',   '#fbbf24', 3),
    (nuova, 'Vinta',          '#34d399', 4),
    (nuova, 'Persa',          '#f87171', 5);

  return nuova;
end;
$$;

-- La chiama l'utente collegato dal browser, non il ruolo di servizio.
grant execute on function public.seed_default_pipeline(uuid) to authenticated;
