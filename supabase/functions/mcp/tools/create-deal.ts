import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, risolviPipeline, utenteCorrente, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "create_deal",
  title: "Crea una trattativa",
  description: "Apre una trattativa nel primo stadio della pipeline. Azienda e contatto sono facoltativi.",
  inputSchema: {
    titolo: z.string().trim().min(2).max(200),
    valore: z.number().min(0).optional(),
    aziendaId: z.string().uuid().optional(),
    contattoId: z.string().uuid().optional(),
    chiusuraPrevista: z.string().optional().describe("AAAA-MM-GG"),
    note: z.string().trim().optional(),
    pipelineId: z.string().uuid().optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const pipeline = await risolviPipeline(supabase, input.pipelineId);
      const utente = await utenteCorrente(supabase);
      const { data: primoStadio, error: erroreStadio } = await supabase
        .from("pipeline_stages")
        .select("id,name")
        .eq("pipeline_id", pipeline.id)
        .order("position", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (erroreStadio) return errore(erroreStadio.message);
      if (!primoStadio) return errore("Questa pipeline non ha stadi: creane almeno uno.");
      const { data, error } = await supabase
        .from("deals")
        .insert({
          title: input.titolo,
          value: input.valore ?? 0,
          company_id: input.aziendaId ?? null,
          contact_id: input.contattoId ?? null,
          close_date: input.chiusuraPrevista ?? null,
          notes: input.note ?? null,
          pipeline_id: pipeline.id,
          stage_id: primoStadio.id,
          owner_id: utente,
          created_by: utente,
        })
        .select()
        .maybeSingle();
      if (error) return errore(error.message);
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: { trattativa: data, stadio: primoStadio.name },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
