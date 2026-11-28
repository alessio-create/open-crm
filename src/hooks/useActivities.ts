import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect } from "react";

export interface Activity {
  id: string;
  deal_id: string | null;
  contact_id: string | null;
  user_id: string;
  type: "call" | "email" | "meeting" | "note";
  title: string;
  description: string | null;
  created_at: string;
  deals?: { id: string; title: string } | null;
  contacts?: { id: string; first_name: string; last_name: string } | null;
  profiles?: { id: string; full_name: string | null; avatar_url: string | null } | null;
}

/**
 * `deal_id` e `contact_id` filtrano sul database, come fa già useTasks.
 *
 * Chi voleva la cronologia di una singola trattativa chiedeva le ultime N
 * attività di TUTTO lo studio e poi le filtrava in JavaScript: bastava che il
 * team registrasse N attività più recenti altrove e quella cronologia
 * spariva, con il prodotto che dichiarava "nessuna attività registrata" su
 * dati che nel database c'erano. Il limite va applicato dopo il filtro, non
 * prima, e l'unico posto dove si può fare è la query.
 *
 * I filtri sono opzionali: le chiamate che non li passano si comportano come
 * prima.
 */
export function useActivities(filters?: { type?: string; limit?: number; since?: string; deal_id?: string; contact_id?: string }) {
  const queryClient = useQueryClient();

  // La guardia che evita di scaricare tutto. Le schede di dettaglio sono
  // montate anche quando non c'è niente di selezionato, quindi passano
  // `{ deal_id: deal?.id }` con l'id ancora `undefined`: senza questa riga il
  // filtro non veniva applicato, il limite nemmeno (le schede non ne chiedono
  // uno, ora che filtrano alla fonte), e partiva una lettura dell'INTERA
  // tabella delle attività con i due join. Chiedere un filtro e non avere
  // ancora l'id significa "non ho niente da mostrare", non "mostrami tutto".
  const filtroPerEntitaVuoto =
    !!filters &&
    (("deal_id" in filters && !filters.deal_id) || ("contact_id" in filters && !filters.contact_id));

  const query = useQuery({
    queryKey: ["activities", filters],
    enabled: !filtroPerEntitaVuoto,
    queryFn: async () => {
      let q = supabase
        .from("activities")
        .select("*, deals(id, title), contacts(id, first_name, last_name)")
        .order("created_at", { ascending: false });
      if (filters?.type) q = q.eq("type", filters.type as any);
      if (filters?.since) q = q.gte("created_at", filters.since);
      if (filters?.deal_id) q = q.eq("deal_id", filters.deal_id);
      if (filters?.contact_id) q = q.eq("contact_id", filters.contact_id);
      if (filters?.limit) q = q.limit(filters.limit);
      const { data, error } = await q;
      if (error) throw error;
      return data as Activity[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("activities-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "activities" }, () => {
        queryClient.invalidateQueries({ queryKey: ["activities"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient]);

  return query;
}

export function useCreateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (activity: {
      deal_id?: string | null;
      contact_id?: string | null;
      user_id: string;
      type: "call" | "email" | "meeting" | "note";
      title: string;
      description?: string | null;
    }) => {
      const { data, error } = await supabase.from("activities").insert(activity).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });
}

export function useUpdateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; title?: string; description?: string | null; type?: "call" | "email" | "meeting" | "note" }) => {
      const { data, error } = await supabase.from("activities").update(updates).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });
}

export function useDeleteActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("activities").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });
}
