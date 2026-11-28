import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Lo stato degli strumenti collegati.
 *
 * Si legge dalla tabella `integration`, che chiunque lavori qui dentro può
 * vedere: sapere se la posta è collegata è informazione di lavoro. I segreti
 * stanno in un'altra tabella, che dal browser non si legge — nemmeno da
 * amministratore.
 *
 * Si scrive invece solo attraverso la funzione `integrations`, che valida la
 * chiave dal fornitore prima di custodirla.
 */
export interface Integrazione {
  provider: string;
  status: "connected" | "broken";
  account: string | null;
  meta: Record<string, unknown>;
  last_ok_at: string | null;
  last_error: string | null;
  connected_at: string;
}

export function useIntegrazioni() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["integrazioni"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("integration").select("*");
      if (error) throw error;
      return (data ?? []) as unknown as Integrazione[];
    },
  });
}

/** Chi sta usando l'app è un amministratore? Lo decide il database. */
export function useSonoAmministratore() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["sono-amministratore", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return false;
      // Stessa funzione che usano le policy: una sola risposta a «chi è admin».
      const { data, error } = await supabase.rpc("has_role", {
        _user_id: user.id,
        _role: "admin",
      });
      if (error) return false;
      return data === true;
    },
  });
}

type Risposta = {
  ok: boolean;
  error?: string;
  account?: string;
  /** Solo il webhook, e SOLO nella risposta di "collega": dopo e' cifrato e non
   *  lo rilegge piu' nessuno. Chi lo perde ne genera un altro. */
  token?: string;
};

/** Il messaggio che l'utente deve leggere quando la porta rifiuta. */
function messaggioDi(risposta: unknown, ricaduta: string): string {
  const r = risposta as Risposta | null;
  return r?.error ?? ricaduta;
}

async function chiamaPorta(corpo: Record<string, unknown>): Promise<Risposta> {
  const { data, error } = await supabase.functions.invoke("integrations", { body: corpo });
  // Un 400 dalla funzione arriva qui come errore: il messaggio utile sta nel
  // corpo della risposta, non in `error.message`, che direbbe solo
  // "Edge Function returned a non-2xx status code".
  if (error) {
    const dettaglio = await leggiCorpoErrore(error);
    throw new Error(dettaglio ?? "Operazione non riuscita.");
  }
  const r = data as Risposta;
  if (!r?.ok) throw new Error(messaggioDi(r, "Operazione non riuscita."));
  return r;
}

/** Tira fuori il messaggio vero dal corpo di un errore delle edge function. */
async function leggiCorpoErrore(error: unknown): Promise<string | null> {
  const contesto = (error as { context?: Response }).context;
  if (!contesto || typeof contesto.json !== "function") return null;
  try {
    const corpo = (await contesto.json()) as Risposta;
    return corpo?.error ?? null;
  } catch {
    return null;
  }
}

export function useCollegaIntegrazione() {
  const queryClient = useQueryClient();
  return useMutation({
    // `api_key` e `from` valgono per i fornitori che custodiscono una chiave
    // LORO (resend). Il webhook non ne ha: il gettone lo genera il server, e
    // ricollegare un webhook gia' collegato e' il modo di revocare il vecchio.
    mutationFn: (v: { provider: string; api_key?: string; from?: string }) =>
      chiamaPorta({ action: "connect", ...v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["integrazioni"] }),
  });
}

export function useProvaIntegrazione() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (provider: string) => chiamaPorta({ action: "test", provider }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["integrazioni"] }),
    // Anche quando fallisce lo stato cambia (diventa "guasto"): va riletto.
    onError: () => queryClient.invalidateQueries({ queryKey: ["integrazioni"] }),
  });
}

export function useScollegaIntegrazione() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (provider: string) => chiamaPorta({ action: "disconnect", provider }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["integrazioni"] }),
  });
}

/**
 * Spedire a un contatto.
 *
 * Si manda l'ID del contatto, non il suo indirizzo: l'email la risolve il
 * server leggendo la rubrica coi permessi di chi chiama. Vale anche di qua —
 * l'interfaccia non ha modo di far scrivere a un indirizzo qualunque, quindi
 * non c'è niente da vietare a parole.
 */
export function useSpedisciEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: { contactId: string; subject: string; body: string; dealId?: string }) => {
      const { data, error } = await supabase.functions.invoke("email-send", { body: v });
      if (error) throw new Error((await leggiCorpoErrore(error)) ?? "Invio non riuscito.");
      const r = data as Risposta & { inviataA?: string; attivitaRegistrata?: boolean };
      if (!r?.ok) throw new Error(messaggioDi(r, "Invio non riuscito."));
      return r;
    },
    onSuccess: () => {
      // L'attività è appena nata: lo storico del contatto la deve mostrare.
      queryClient.invalidateQueries({ queryKey: ["activities"] });
      queryClient.invalidateQueries({ queryKey: ["integrazioni"] });
    },
  });
}
