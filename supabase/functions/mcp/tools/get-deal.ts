import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "get_deal",
  title: "Apri una trattativa",
  description: "Una trattativa per intero: dati, azienda, contatto, stadio, e le ultime attività registrate.",
  inputSchema: { id: z.string().uuid().describe("Id della trattativa.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const { data: trattativa, error } = await supabase
        .from("deals")
        .select("*,companies(id,name,industry,website),contacts(id,first_name,last_name,email,phone),pipeline_stages(name,position)")
        .eq("id", id)
        .maybeSingle();
      if (error) return errore(error.message);
      if (!trattativa) return errore(`Trattativa non trovata: ${id}`);
      const { data: attivita } = await supabase
        .from("activities")
        .select("id,type,title,description,created_at")
        .eq("deal_id", id)
        .order("created_at", { ascending: false })
        .limit(20);
      const risultato = { ...trattativa, attivita: attivita ?? [] };
      return {
        content: [{ type: "text", text: JSON.stringify(risultato) }],
        structuredContent: { trattativa: risultato },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
