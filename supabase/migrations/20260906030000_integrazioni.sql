-- Le integrazioni: due tabelle, non una.
--
-- La divisione non è pignoleria, è la sola cosa che rende dimostrabile la
-- promessa "i vostri segreti non li legge nessuno". Lo stato di un
-- collegamento è informazione di lavoro — chi è collegato, da quando, se si è
-- rotto — e va letta da chiunque lavori qui dentro. La chiave API invece non
-- deve poter uscire NEMMENO per l'amministratore: quindi vive in una tabella
-- con la RLS accesa e **zero policy**, dove entra solo il ruolo di servizio.
-- Zero policy vuol dire zero righe restituite, per chiunque, sempre. È una
-- prova che si fa in dieci secondi dalla console del browser.
--
-- Una coppia sola per tutte le integrazioni, non una per fornitore: qui la
-- portata è identica per ognuna (una installazione, una riga per fornitore) e
-- l'unica cosa che cambia sono due o tre identificativi remoti — che è
-- esattamente il lavoro di una colonna jsonb. Otto tabelle da otto righe sono
-- la definizione del problema che non vogliamo avere.

create table if not exists public.integration (
  provider     text primary key,
  status       text not null default 'connected'
                 check (status in ('connected', 'broken')),
  -- Quello che il cliente riconosce: il dominio, il numero, il nome del conto.
  account      text,
  -- Identificativi remoti NON segreti (id di un webhook, mittente scelto…).
  meta         jsonb not null default '{}'::jsonb,
  last_ok_at   timestamptz,
  -- Già sanificato quando si scrive: non ci finisce mai una chiave dentro.
  last_error   text,
  connected_by uuid references auth.users (id) on delete set null,
  connected_at timestamptz not null default now()
);

alter table public.integration enable row level security;

do $$ begin
  create policy integrazioni_lettura on public.integration
    for select to authenticated using (true);
exception when duplicate_object then null; end $$;

-- Nessuna policy di scrittura, di proposito: si scrive solo dalla funzione
-- `integrations`, che valida la chiave dal fornitore prima di salvarla.

create table if not exists public.integration_secret (
  provider   text primary key references public.integration (provider) on delete cascade,
  -- Un unico oggetto JSON cifrato con AES-GCM: una chiamata per cifrare, una
  -- per decifrare. Una colonna per segreto sarebbe una migrazione a ogni
  -- fornitore nuovo.
  secret_enc text not null
);

alter table public.integration_secret enable row level security;
-- RLS accesa e nessuna policy: nemmeno il superutente dell'applicazione legge
-- qui. Solo il ruolo di servizio, dentro una funzione.
