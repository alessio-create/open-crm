-- Il primo che entra è l'amministratore.
--
-- IL PROBLEMA, che si vedeva solo consegnando: per scrivere in `user_roles`
-- bisogna già essere amministratori, e nessuno lo diventava mai. Il trigger
-- sul nuovo utente creava solo il profilo. Su un progetto Supabase appena
-- consegnato al cliente, quindi, `has_role(_, 'admin')` rispondeva `false` a
-- chiunque — titolare compreso.
--
-- Cosa vedeva il cliente il primo giorno: in Impostazioni → Team il bottone
-- per invitare un collega risponde «Solo un amministratore può invitare
-- qualcuno», e in Integrazioni la posta non si collega. Due schermate che
-- promettono un'azione che non può avvenire, e nessun modo di sbloccarle da
-- dentro il prodotto: serviva una riga di SQL scritta a mano da noi, su ogni
-- installazione, e nessuno se ne sarebbe ricordato.
--
-- LA REGOLA: il primo account creato su questo database è l'amministratore.
-- Non è una scorciatoia — su un'installazione monocliente il primo che si
-- registra È il titolare dello studio, perché il progetto è appena nato e
-- l'indirizzo lo conosce solo lui. Dal secondo in poi si entra su invito, e
-- il ruolo glielo assegna `team-invite` prima ancora del primo accesso.
--
-- Perché dentro il trigger e non in una migrazione a parte: una migrazione
-- girerebbe quando di utenti non ce n'è ancora nessuno, e non troverebbe
-- nessuno da promuovere.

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

  -- `not exists` sull'intera tabella, non sul solo ruolo admin: se qualcuno
  -- ha già un ruolo qualunque, il prodotto è avviato e questo non è più il
  -- primo giorno.
  if not exists (select 1 from public.user_roles) then
    insert into public.user_roles (user_id, role)
    values (new.id, 'admin')
    on conflict (user_id, role) do nothing;
  end if;

  return new;
end;
$$;

-- E il recupero per i database già in piedi, dove il primo utente esiste da
-- prima di questa migrazione e non ha nessun ruolo: si promuove il più
-- vecchio, una volta sola.
insert into public.user_roles (user_id, role)
select u.id, 'admin'
from auth.users u
where not exists (select 1 from public.user_roles)
order by u.created_at
limit 1
on conflict (user_id, role) do nothing;
