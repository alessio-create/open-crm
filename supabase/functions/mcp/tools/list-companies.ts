import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "list_companies",
  title: "Elenca aziende e contatti",
  description: "Cerca fra le aziende in rubrica; con `conContatti`, allega anche le persone collegate.",
  inputSchema: {
    cerca: z.string().trim().optional().describe("Filtro sul nome dell'azienda."),
    conContatti: z.boolean().default(false).describe("Se vero, allega i contatti di ogni azienda."),
    limite: z.number().int().min(1).max(100).default(50),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ cerca, conContatti, limite }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const campi = conContatti
        ? "id,name,industry,website,contacts(id,first_name,last_name,email,phone,position)"
        : "id,name,industry,website";
      let q = supabase.from("companies").select(campi).order("name").limit(limite ?? 50);
      if (cerca) q = q.ilike("name", `%${cerca}%`);
      const { data, error } = await q;
      if (error) return errore(error.message);
      return {
        content: [{ type: "text", text: JSON.stringify(data ?? []) }],
        structuredContent: { aziende: data ?? [] },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
