-- Il collegamento dell'agente, acceso da chi lo usa.
--
-- Fino a ieri chiunque avesse un account poteva collegare la propria AI, e non
-- c'era modo di revocare. Non è un buco della RLS — l'agente resta comunque
-- limitato ai permessi della persona — ma è una scelta che nessuno ha mai
-- fatto consapevolmente, ed è quella che un cliente chiede per prima: «se
-- domani cambio idea, come lo spengo?».
--
-- Da qui in poi: acceso da chi lo vuole, spento in partenza, revocabile in un
-- click. E ogni volta che un agente lavora si aggiorna `ultimo_uso_at`, così
-- si vede se un collegamento è vivo o dimenticato.

create table if not exists public.agente_collegamento (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  attivo        boolean not null default true,
  attivato_at   timestamptz not null default now(),
  ultimo_uso_at timestamptz
);

alter table public.agente_collegamento enable row level security;

-- Ognuno vede e governa soltanto il proprio collegamento. Non c'è motivo per
-- cui un collega debba sapere se qualcun altro usa un'AI.
do $$ begin
  create policy agente_proprio on public.agente_collegamento
    for all to authenticated
    using (user_id = auth.uid())
    with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;

-- Segna che l'agente ha lavorato adesso. La chiama la funzione MCP col token
-- di chi sta usando l'agente, quindi la RLS fa da sola il controllo: non serve
-- passare un id, e non si può scrivere sulla riga di un altro.
create or replace function public.agente_visto()
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  acceso boolean;
begin
  update public.agente_collegamento
     set ultimo_uso_at = now()
   where user_id = auth.uid() and attivo
   returning attivo into acceso;
  return coalesce(acceso, false);
end;
$$;

-- Il proprietario si ricava dalla sessione, non si scrive dal client: così non
-- si può sbagliare (una riga senza user_id sarebbe respinta dalla policy) e
-- non si può falsificare (nessuno può creare la riga di un altro).
alter table public.agente_collegamento alter column user_id set default auth.uid();
