import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Gli inviti al team.
 *
 * Prima vivevano in uno stato React: comparivano in elenco e sparivano al
 * ricaricamento, e chi invitava restava convinto di aver fatto qualcosa. Ora
 * passano dalla funzione `team-invite`, che manda l'email davvero e assegna il
 * ruolo prima ancora che la persona entri.
 */
export interface InvitoInSospeso {
  email: string;
  invitato_il: string;
}

/** Quello che la funzione restituisce, oltre a `ok`. */
type RispostaInviti = {
  ok: boolean;
  error?: string;
  email?: string;
  esisteva?: boolean;
  inSospeso?: InvitoInSospeso[];
};

async function chiamaInviti(corpo: Record<string, unknown>): Promise<RispostaInviti> {
  const { data, error } = await supabase.functions.invoke("team-invite", { body: corpo });
  if (error) {
    // Il messaggio buono sta nel corpo: `error.message` direbbe solo
    // "Edge Function returned a non-2xx status code".
    const contesto = (error as { context?: Response }).context;
    let dettaglio: string | null = null;
    try {
      dettaglio = ((await contesto?.json()) as { error?: string })?.error ?? null;
    } catch {
      dettaglio = null;
    }
    throw new Error(dettaglio ?? "Operazione non riuscita.");
  }
  const r = data as RispostaInviti;
  if (!r?.ok) throw new Error(r?.error ?? "Operazione non riuscita.");
  return r;
}

/** Chi è stato invitato e non è ancora entrato. Solo per amministratori. */
export function useInvitiInSospeso(abilitato: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["inviti-in-sospeso"],
    enabled: !!user && abilitato,
    queryFn: async () => {
      const r = await chiamaInviti({ action: "list" });
      return r.inSospeso ?? [];
    },
  });
}

export function useInvita() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { email: string; role: string; full_name?: string }) =>
      chiamaInviti({ action: "invite", ...v }).then((r) => ({
        email: r.email ?? v.email,
        esisteva: r.esisteva === true,
      })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inviti-in-sospeso"] });
      // Il profilo nasce all'invito, quindi l'elenco dei membri cambia subito.
      queryClient.invalidateQueries({ queryKey: ["all-profiles"] });
      queryClient.invalidateQueries({ queryKey: ["all-roles"] });
    },
  });
}
