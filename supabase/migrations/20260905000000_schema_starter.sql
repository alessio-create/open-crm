-- Lo schema dello starter, per intero.
--
-- Perché esiste questo file: il template da cui nasce lo starter NON aveva
-- migrazioni. Lo schema viveva solo dentro il progetto Supabase del
-- fornitore del template — cioè in un posto che non possiamo consegnare a un
-- cliente. Senza
-- questo file, "il prodotto è tuo" sarebbe una mezza verità: il codice sì, il
-- database no.
--
-- Ricostruito dai tipi generati (src/integrations/supabase/types.ts), che
-- descrivono colonne, obbligatorietà e chiavi esterne. Le POLICY invece non
-- erano leggibili da lì: quelle qui sotto sono scritte da noi, e sono la
-- versione che capiamo e sappiamo difendere.
--
-- Regola dell'impianto: i dati sono dello **studio** (team), non della singola
-- persona. Chi appartiene al team vede il lavoro del team — altrimenti due
-- colleghi sulla stessa trattativa non si vedrebbero, che è il modo più veloce
-- di far abbandonare un gestionale.

-- ─── Tipi ────────────────────────────────────────────────────────────────────
do $$ begin
  create type public.activity_type as enum ('call', 'email', 'meeting', 'note');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.app_role as enum ('admin', 'manager', 'rep');
exception when duplicate_object then null; end $$;

-- ─── Persone, squadre, ruoli ─────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  company text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (team_id, user_id)
);

-- I ruoli stanno in una tabella a parte, non come colonna del profilo: un
-- utente non deve poter cambiare il proprio ruolo modificando il proprio
-- profilo. È la differenza fra un permesso e una preferenza.
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

-- ─── Le due funzioni su cui poggiano tutte le policy ─────────────────────────
-- SECURITY DEFINER di proposito: senza, la policy su una tabella che interroga
-- un'altra tabella protetta entrerebbe in ricorsione infinita.
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role);
$$;

create or replace function public.is_team_member(_user_id uuid, _team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.team_members where user_id = _user_id and team_id = _team_id);
$$;

-- ─── Rubrica ─────────────────────────────────────────────────────────────────
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text,
  website text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  position text,
  tags text[],
  company_id uuid references public.companies (id) on delete set null,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Pipeline e trattative ───────────────────────────────────────────────────
create table if not exists public.pipelines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team_id uuid references public.teams (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  pipeline_id uuid not null references public.pipelines (id) on delete cascade,
  name text not null,
  color text not null default '#94a3b8',
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  pipeline_id uuid not null references public.pipelines (id) on delete cascade,
  stage_id uuid not null references public.pipeline_stages (id) on delete restrict,
  company_id uuid references public.companies (id) on delete set null,
  contact_id uuid references public.contacts (id) on delete set null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  value numeric default 0,
  -- La probabilità è una percentuale: fuori da 0-100 la previsione mente.
  probability integer default 100 check (probability between 0 and 100),
  close_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Attività e cose da fare ─────────────────────────────────────────────────
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  type public.activity_type not null,
  title text not null,
  description text,
  deal_id uuid references public.deals (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Un'attività appesa al nulla non si ritrova più: deve stare su qualcosa.
  constraint activities_su_qualcosa check (deal_id is not null or contact_id is not null)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  due_date date,
  priority text not null default 'media',
  completed boolean not null default false,
  deal_id uuid references public.deals (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  message text,
  reference_type text,
  reference_id uuid,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── Indici: le letture che l'applicazione fa davvero ────────────────────────
create index if not exists deals_pipeline_idx on public.deals (pipeline_id);
create index if not exists deals_stage_idx on public.deals (stage_id);
create index if not exists deals_owner_idx on public.deals (owner_id);
create index if not exists deals_close_date_idx on public.deals (close_date);
create index if not exists activities_deal_idx on public.activities (deal_id);
create index if not exists activities_contact_idx on public.activities (contact_id);
create index if not exists tasks_due_idx on public.tasks (due_date) where completed = false;
create index if not exists contacts_company_idx on public.contacts (company_id);
create index if not exists stages_pipeline_idx on public.pipeline_stages (pipeline_id, position);
create index if not exists notifications_utente_idx on public.notifications (user_id) where read = false;
create index if not exists team_members_user_idx on public.team_members (user_id);

-- ─── RLS ─────────────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.user_roles enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.pipelines enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.deals enable row level security;
alter table public.activities enable row level security;
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
alter table public.email_templates enable row level security;

-- Il profilo: ognuno vede tutti (servono i nomi dei colleghi), modifica il suo.
do $$ begin
  create policy profiles_lettura on public.profiles for select to authenticated using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy profiles_proprio on public.profiles for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;

-- I ruoli si leggono, non si scrivono dall'applicazione: chi può cambiarli è
-- un amministratore, e passa da qui esplicitamente.
do $$ begin
  create policy ruoli_lettura on public.user_roles for select to authenticated using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy ruoli_amministratore on public.user_roles for all to authenticated
    using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
exception when duplicate_object then null; end $$;

-- Squadre: si vede la propria; la crea chiunque (diventa il suo titolare).
do $$ begin
  create policy squadre_proprie on public.teams for select to authenticated
    using (public.is_team_member(auth.uid(), id) or created_by = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy squadre_creazione on public.teams for insert to authenticated
    with check (created_by = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy squadre_gestione on public.teams for update to authenticated
    using (created_by = auth.uid() or public.has_role(auth.uid(), 'admin'));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy membri_lettura on public.team_members for select to authenticated
    using (user_id = auth.uid() or public.is_team_member(auth.uid(), team_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy membri_gestione on public.team_members for all to authenticated
    using (exists (select 1 from public.teams t where t.id = team_id and t.created_by = auth.uid())
           or public.has_role(auth.uid(), 'admin'))
    with check (exists (select 1 from public.teams t where t.id = team_id and t.created_by = auth.uid())
           or public.has_role(auth.uid(), 'admin'));
exception when duplicate_object then null; end $$;

-- Il lavoro è dello studio: chi è dentro lo vede tutto.
-- (Starter monocliente: un solo studio per installazione. Se un giorno servisse
--  separare più studi nella stessa base, il filtro va messo QUI, non nel codice.)
do $$ begin
  create policy aziende_lavoro on public.companies for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy contatti_lavoro on public.contacts for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy pipeline_lavoro on public.pipelines for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy stadi_lavoro on public.pipeline_stages for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy trattative_lavoro on public.deals for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy attivita_lavoro on public.activities for all to authenticated using (true) with check (true);
exception when duplicate_object then null; end $$;

-- Le cose da fare restano personali: l'agenda di un collega non è affare di tutti.
do $$ begin
  create policy compiti_propri on public.tasks for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy notifiche_proprie on public.notifications for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy modelli_email_propri on public.email_templates for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
exception when duplicate_object then null; end $$;

-- ─── Il profilo nasce con l'utente ───────────────────────────────────────────
-- Senza questo, un utente appena registrato entra in un prodotto che non sa
-- come si chiama, e ogni schermata che mostra un nome resta vuota.
create or replace function public.gestisci_nuovo_utente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists al_nuovo_utente on auth.users;
create trigger al_nuovo_utente
  after insert on auth.users
  for each row execute function public.gestisci_nuovo_utente();
