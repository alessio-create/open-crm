-- Le notifiche, finalmente create da qualcuno.
--
-- La campana c'era, la tabella c'era, la schermata c'era — ma nessuna riga
-- veniva mai scritta, da nessuna parte del prodotto. Il cliente avrebbe visto
-- "nessuna notifica" per sempre, concludendo che la funzione è rotta invece
-- che assente.
--
-- Perché trigger e non codice dell'applicazione: la stessa scrittura arriva
-- da tre posti diversi — l'interfaccia, l'agente via MCP, e domani una
-- funzione di servizio. Una guardia nel punto condiviso è una guardia sola;
-- tre guardie negli chiamanti sono tre guardie che col tempo divergono, e la
-- prima a divergere è quella che nessuno ricorda di aggiornare.
--
-- SECURITY DEFINER è obbligatorio, non una scorciatoia: la policy delle
-- notifiche è `user_id = auth.uid()`, quindi una notifica scritta PER UN
-- ALTRO utente verrebbe rifiutata dalla RLS. Stessa forma di
-- `gestisci_nuovo_utente`.

-- ─── Trattativa assegnata a te ───────────────────────────────────────────────
create or replace function public.notifica_trattativa_assegnata()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Nessuna notifica se te la sei assegnata da solo: sai già di averlo fatto.
  if new.owner_id is distinct from auth.uid()
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    insert into public.notifications (user_id, type, title, message, reference_type, reference_id)
    values (new.owner_id, 'deal_assigned', 'Nuova trattativa assegnata', new.title, 'deal', new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trattativa_assegnata on public.deals;
create trigger trattativa_assegnata
  after insert or update of owner_id on public.deals
  for each row execute function public.notifica_trattativa_assegnata();

-- ─── Un collega ha registrato un'attività su una trattativa tua ──────────────
create or replace function public.notifica_attivita()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  titolare uuid;
  titolo_trattativa text;
begin
  if new.deal_id is null then
    return new;
  end if;

  select owner_id, title into titolare, titolo_trattativa
  from public.deals where id = new.deal_id;

  -- Solo se il proprietario è un altro: le proprie attività non si annunciano.
  if titolare is not null and titolare is distinct from new.user_id then
    insert into public.notifications (user_id, type, title, message, reference_type, reference_id)
    values (titolare, 'activity_logged', 'Attività su una tua trattativa',
            new.title || ' · ' || titolo_trattativa, 'deal', new.deal_id);
  end if;
  return new;
end;
$$;

drop trigger if exists attivita_registrata on public.activities;
create trigger attivita_registrata
  after insert on public.activities
  for each row execute function public.notifica_attivita();

-- Solo queste due, di proposito.
-- Le cose da fare sono già personali (la policy è `user_id = auth.uid()`),
-- quindi nessuno può assegnarne una a un altro: una notifica lì non avrebbe
-- destinatario. I promemoria a scadenza vogliono uno schedulatore, che è un
-- altro lavoro. E nessuna email per notifica: è il modo più rapido di farsi
-- silenziare in due settimane.
