import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

/** La data di oggi in formato AAAA-MM-GG, che è come stanno scritte le scadenze. */
function giorno(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default defineTool({
  name: "list_tasks",
  title: "Cosa c'è da fare",
  description:
    "Le cose da fare: scadute, in giornata, entro la settimana o tutte. È la risposta a «cosa devo fare oggi».",
  inputSchema: {
    quando: z.enum(["scadute", "oggi", "settimana", "tutte"]).default("oggi"),
    includiFatte: z.boolean().default(false),
    limite: z.number().int().min(1).max(100).default(50),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ quando, includiFatte, limite }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      let q = supabase
        .from("tasks")
        .select("id,title,description,due_date,priority,completed,deal_id,contact_id")
        .order("due_date", { ascending: true })
        .limit(limite ?? 50);
      if (!includiFatte) q = q.eq("completed", false);

      // "oggi" include il passato di proposito: le cose in ritardo sono quelle
      // che contano, e nasconderle sarebbe il modo peggiore di rispondere.
      const oggi = new Date();
      if (quando === "scadute") q = q.lt("due_date", giorno(oggi));
      if (quando === "oggi") q = q.lte("due_date", giorno(oggi));
      if (quando === "settimana") {
        const fraSette = new Date(oggi);
        fraSette.setDate(fraSette.getDate() + 7);
        q = q.lte("due_date", giorno(fraSette));
      }

      const { data, error } = await q;
      if (error) return errore(error.message);
      return {
        content: [{ type: "text", text: JSON.stringify(data ?? []) }],
        structuredContent: { daFare: data ?? [] },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
