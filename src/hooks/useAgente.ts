import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Il collegamento dell'agente, per la persona collegata.
 *
 * Una riga per utente: la RLS fa in modo che ognuno veda e governi solo la
 * propria, quindi qui non si filtra per `user_id` — filtrarlo di nuovo nel
 * client darebbe l'illusione che sia il client a proteggere il dato.
 */
export interface Collegamento {
  user_id: string;
  attivo: boolean;
  attivato_at: string;
  ultimo_uso_at: string | null;
}

export function useCollegamentoAgente() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["agente-collegamento"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agente_collegamento")
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return (data as Collegamento | null) ?? null;
    },
  });
}

/** Accende il collegamento (o lo riaccende se era stato spento). */
export function useAttivaAgente() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Nessuna sessione");
      const { data, error } = await supabase
        .from("agente_collegamento")
        .upsert(
          { user_id: user.id, attivo: true, attivato_at: new Date().toISOString() },
          { onConflict: "user_id" },
        )
        .select()
        .single();
      if (error) throw error;
      return data as Collegamento;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["agente-collegamento"] }),
  });
}

/**
 * Spegne il collegamento. Non cancella la riga: si conserva quando era stato
 * acceso e quando è stato usato l'ultima volta, che è l'informazione che serve
 * se un giorno bisogna capire cosa è successo.
 */
export function useDisattivaAgente() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Nessuna sessione");
      const { error } = await supabase
        .from("agente_collegamento")
        .update({ attivo: false })
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["agente-collegamento"] }),
  });
}
