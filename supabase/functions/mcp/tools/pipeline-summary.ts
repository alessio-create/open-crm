import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, risolviPipeline, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "pipeline_summary",
  title: "Com'è messa la pipeline",
  description:
    "Riassume la pipeline: quante trattative e quanto valore per stadio, più il valore pesato per probabilità (la previsione onesta).",
  inputSchema: { pipelineId: z.string().uuid().optional() },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ pipelineId }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const pipeline = await risolviPipeline(supabase, pipelineId);
      const [{ data: stadi, error: e1 }, { data: trattative, error: e2 }] = await Promise.all([
        supabase
          .from("pipeline_stages")
          .select("id,name,position")
          .eq("pipeline_id", pipeline.id)
          .order("position"),
        supabase.from("deals").select("stage_id,value,probability").eq("pipeline_id", pipeline.id),
      ]);
      if (e1) return errore(e1.message);
      if (e2) return errore(e2.message);

      const perStadio = (stadi ?? []).map((s) => {
        const righe = (trattative ?? []).filter((d) => d.stage_id === s.id);
        const valore = righe.reduce((t, d) => t + Number(d.value ?? 0), 0);
        // Previsione pesata: senza probabilità si assume 100%, così una pipeline
        // non compilata non sparisce dal totale invece di gridare.
        const pesato = righe.reduce(
          (t, d) => t + Number(d.value ?? 0) * (Number(d.probability ?? 100) / 100),
          0,
        );
        return { stadio: s.name, trattative: righe.length, valore, valorePesato: Math.round(pesato) };
      });

      const riassunto = {
        pipeline: pipeline.name,
        trattativeTotali: (trattative ?? []).length,
        valoreTotale: perStadio.reduce((t, s) => t + s.valore, 0),
        previsionePesata: perStadio.reduce((t, s) => t + s.valorePesato, 0),
        perStadio,
      };
      return {
        content: [{ type: "text", text: JSON.stringify(riassunto) }],
        structuredContent: { riassunto },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
