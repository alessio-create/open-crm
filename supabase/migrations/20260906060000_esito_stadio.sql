-- Cosa significa uno stadio, indipendentemente da come si chiama.
--
-- Difetto trovato traducendo: la dashboard e i report cercavano gli stadi per
-- NOME — `where name in ('Won','Lost')`. Tradotti in italiano quei nomi non
-- corrispondono più a niente: tasso di conversione a zero e grafico vuoto, e
-- nessun errore da nessuna parte.
--
-- Ma tradurre le query sarebbe stata una pezza sulla pezza: il cliente può
-- rinominare gli stadi dalle impostazioni quando vuole, ed è una cosa che gli
-- diciamo di fare. Il primo che rinomina "Vinta" in "Chiusa positiva" rompe di
-- nuovo la stessa cosa, e la prossima volta nessuno collegherà le due cose.
--
-- Il significato di uno stadio va detto una volta e non cambia con l'etichetta.

alter table public.pipeline_stages
  add column if not exists esito text
    check (esito is null or esito in ('vinta', 'persa'));

comment on column public.pipeline_stages.esito is
  'Cosa vuol dire arrivare qui: vinta, persa, o niente (uno stadio di mezzo). Il nome puo'' cambiare, questo no.';

-- Gli stadi che esistono già: si riconoscono dal nome adesso, una volta sola.
update public.pipeline_stages
   set esito = 'vinta'
 where esito is null and lower(name) in ('vinta', 'won', 'vinte');

update public.pipeline_stages
   set esito = 'persa'
 where esito is null and lower(name) in ('persa', 'lost', 'perse');

-- E la pipeline predefinita nasce già con l'esito segnato.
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

  insert into public.pipeline_stages (pipeline_id, name, color, position, esito)
  values
    (nuova, 'Primo contatto', '#94a3b8', 0, null),
    (nuova, 'Qualificato',    '#60a5fa', 1, null),
    (nuova, 'Proposta',       '#a78bfa', 2, null),
    (nuova, 'Negoziazione',   '#fbbf24', 3, null),
    (nuova, 'Vinta',          '#34d399', 4, 'vinta'),
    (nuova, 'Persa',          '#f87171', 5, 'persa');

  return nuova;
end;
$$;

grant execute on function public.seed_default_pipeline(uuid) to authenticated;
