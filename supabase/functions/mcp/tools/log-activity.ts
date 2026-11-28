import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import { supabaseForUser, utenteCorrente, errore, agenteAbilitato, nonAbilitato } from "../supabase.ts";

export default defineTool({
  name: "log_activity",
  title: "Registra un'attività",
  description: "Annota una chiamata, un'email, un incontro o una nota su una trattativa o un contatto.",
  inputSchema: {
    tipo: z.enum(["call", "email", "meeting", "note"]),
    titolo: z.string().trim().min(2).max(200),
    descrizione: z.string().trim().optional(),
    trattativaId: z.string().uuid().optional(),
    contattoId: z.string().uuid().optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ tipo, titolo, descrizione, trattativaId, contattoId }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");
    if (!trattativaId && !contattoId) {
      return errore("Serve almeno una trattativa o un contatto a cui agganciarla.");
    }
    try {
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();
      const utente = await utenteCorrente(supabase);
      const { data, error } = await supabase
        .from("activities")
        .insert({
          type: tipo,
          title: titolo,
          description: descrizione ?? null,
          deal_id: trattativaId ?? null,
          contact_id: contattoId ?? null,
          user_id: utente,
        })
        .select()
        .maybeSingle();
      if (error) return errore(error.message);
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: { attivita: data },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
