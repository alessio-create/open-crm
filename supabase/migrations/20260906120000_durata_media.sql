-- La "Durata media" del cruscotto.
--
-- La schermata la chiedeva a una funzione `avg_sales_cycle` che nel database
-- non è mai esistita: la chiamata dava 404, il risultato veniva letto come
-- zero, e la scheda mostrava un trattino per sempre. Nessun errore a schermo,
-- nessuno che se ne accorge. È lo stesso inciampo di `seed_default_pipeline`:
-- i tipi generati descrivono le tabelle, non le funzioni, quindi il
-- compilatore non può accorgersene.
--
-- Cosa misura, detto con onestà: non esiste una colonna che registri QUANDO
-- una trattativa è stata vinta. Si usa quindi lo scarto fra la creazione e
-- l'ultima modifica delle trattative che oggi stanno nello stadio "vinta" —
-- che per una trattativa chiusa è quasi sempre il momento in cui è stata
-- spostata lì. Se un giorno serve il dato esatto, la strada è una colonna
-- `vinta_il` scritta da un trigger sul cambio di stadio, non una query più
-- furba su queste due.
--
-- NON è `security definer`, ed è deliberato: gira coi permessi di chi chiama,
-- quindi la media si calcola sulle sole trattative che quella persona
-- potrebbe già aprire a mano. Le altre tre schede del cruscotto contano allo
-- stesso modo — tutto ciò che si vede, non solo il proprio.

create or replace function public.avg_sales_cycle(p_since timestamptz default null)
returns integer
language sql
stable
set search_path = public
as $$
  select coalesce(
    round(avg(extract(epoch from (d.updated_at - d.created_at)) / 86400))::integer,
    0
  )
  from public.deals d
  join public.pipeline_stages s on s.id = d.stage_id
  where s.esito = 'vinta'
    and (p_since is null or d.created_at >= p_since)
    and d.updated_at > d.created_at;
$$;

comment on function public.avg_sales_cycle(timestamptz) is
  'Giorni medi fra apertura e chiusura delle trattative vinte visibili a chi chiama. Approssimata: usa updated_at, non esiste una data di vittoria.';

grant execute on function public.avg_sales_cycle(timestamptz) to authenticated;
