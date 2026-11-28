import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, risolviPipeline, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "list_deals",
  title: "Elenca le trattative",
  description:
    "Elenca le trattative della pipeline, con azienda, contatto, valore, probabilità e data di chiusura. Si può filtrare per stadio o per chiusura entro una data.",
  inputSchema: {
    stadio: z.string().optional().describe("Nome dello stadio, es. 'Proposta'."),
    chiudeEntro: z.string().optional().describe("Solo le trattative con chiusura prevista entro questa data (AAAA-MM-GG)."),
    pipelineId: z.string().uuid().optional().describe("Pipeline specifica. Senza, la prima accessibile."),
    limite: z.number().int().min(1).max(100).default(50),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ stadio, chiudeEntro, pipelineId, limite }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const pipeline = await risolviPipeline(supabase, pipelineId);
      let q = supabase
        .from("deals")
        .select("id,title,value,probability,close_date,notes,companies(name),contacts(first_name,last_name),pipeline_stages(name,position)")
        .eq("pipeline_id", pipeline.id)
        .limit(limite ?? 50);
      if (chiudeEntro) q = q.lte("close_date", chiudeEntro);
      const { data, error } = await q;
      if (error) return errore(error.message);
      // Il filtro per stadio si fa qui: il nome sta nella tabella collegata.
      const righe = (data ?? []).filter((d: Record<string, unknown>) => {
        const s = d.pipeline_stages as { name?: string } | null;
        return !stadio || s?.name?.toLowerCase() === stadio.toLowerCase();
      });
      return {
        content: [{ type: "text", text: JSON.stringify({ pipeline: pipeline.name, trattative: righe }) }],
        structuredContent: { pipeline: pipeline.name, trattative: righe },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
