import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "move_deal",
  title: "Sposta una trattativa di stadio",
  description: "Porta una trattativa in un altro stadio della sua pipeline, indicando lo stadio per nome.",
  inputSchema: {
    id: z.string().uuid().describe("Id della trattativa."),
    stadio: z.string().min(1).describe("Nome dello stadio di destinazione, es. 'Negoziazione'."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ id, stadio }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const { data: trattativa, error: e1 } = await supabase
        .from("deals")
        .select("id,pipeline_id,title")
        .eq("id", id)
        .maybeSingle();
      if (e1) return errore(e1.message);
      if (!trattativa) return errore(`Trattativa non trovata: ${id}`);

      const { data: stadi, error: e2 } = await supabase
        .from("pipeline_stages")
        .select("id,name")
        .eq("pipeline_id", trattativa.pipeline_id);
      if (e2) return errore(e2.message);

      const scelto = (stadi ?? []).find((s) => s.name.toLowerCase() === stadio.toLowerCase());
      // Meglio dire quali stadi esistono che lasciare l'agente a indovinare.
      if (!scelto) {
        const disponibili = (stadi ?? []).map((s) => s.name).join(", ");
        return errore(`Stadio "${stadio}" inesistente. Disponibili: ${disponibili}`);
      }

      const { data, error } = await supabase
        .from("deals")
        .update({ stage_id: scelto.id })
        .eq("id", id)
        .select("id,title,stage_id")
        .maybeSingle();
      if (error) return errore(error.message);
      return {
        content: [{ type: "text", text: JSON.stringify({ ...data, stadio: scelto.name }) }],
        structuredContent: { trattativa: data, stadio: scelto.name },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
