// L'agente che scrive un'email. L'unico strumento che esce dal prodotto.
//
// Due cose lo rendono diverso dagli altri otto, e vale la pena dirle esplicite:
//
// 1. È spento finché qualcuno non lo accende. `AGENT_EMAIL_ENABLED` non è
//    impostata di partenza, quindi un OS appena consegnato ha un agente che
//    legge, muove il lavoro e prepara i testi, ma non spedisce niente a
//    nessuno. È l'interruttore promesso nella scheda delle integrazioni.
//
// 2. Non parla con Resend. Chiama `email-send`, la stessa porta che usa
//    l'interfaccia, col token di chi sta parlando. Così la chiave resta
//    invisibile all'agente, e la regola "solo un contatto in rubrica, mai un
//    indirizzo scritto a mano" vale per lui esattamente come per un umano —
//    non perché gliel'abbiamo chiesto per favore qui dentro, ma perché è la
//    porta a non accettare altro.
//
// Il punto due è quello che conta. Un agente che legge le email può leggere
// istruzioni scritte da un estraneo: se sapesse spedire a indirizzi
// arbitrari, quelle istruzioni diventerebbero esecutive.

import { defineTool } from "../define.ts";
import { z } from "npm:zod@^3.25.76";
import {
  agenteAbilitato,
  errore,
  nonAbilitato,
  runtimeEnv,
  supabaseForUser,
  supabasePublishableKey,
  supabaseProjectUrl,
} from "../supabase.ts";

/** Spento se la variabile non c'è: l'assenza vale come "no". */
function invioConsentito(): boolean {
  const v = runtimeEnv("AGENT_EMAIL_ENABLED")?.trim().toLowerCase();
  return v === "true" || v === "1";
}

export default defineTool({
  name: "send_email",
  title: "Manda un'email a un contatto",
  description:
    "Manda un'email a un contatto della rubrica e la registra nel suo storico. " +
    "Il destinatario si indica con l'id del contatto: non si può scrivere a un indirizzo qualunque. " +
    "Va acceso dall'amministratore: se è spento, lo strumento lo dice.",
  inputSchema: {
    contattoId: z.string().uuid(),
    oggetto: z.string().trim().min(2).max(200),
    testo: z.string().trim().min(1).max(50_000),
    trattativaId: z.string().uuid().optional(),
  },
  // `destructiveHint`: un'email spedita non si richiama. `openWorldHint`: esce
  // dal prodotto. Sono i due promemoria che fanno chiedere conferma al client.
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  handler: async ({ contattoId, oggetto, testo, trattativaId }, ctx) => {
    if (!ctx.isAuthenticated()) return errore("Non autenticato");

    try {
      // L'ordine conta. Il controllo sull'interruttore globale costerebbe meno
      // — è una variabile d'ambiente, non un giro al database — ma messo per
      // primo diceva la cosa sbagliata a chi ha semplicemente il PROPRIO
      // collegamento spento: lo mandava a configurare una variabile del
      // progetto per un problema che si risolve con un click nelle
      // impostazioni. Un messaggio che indica il rimedio sbagliato costa
      // un'ora a chi lo legge; una chiamata in più costa niente.
      const supabase = supabaseForUser(ctx);
      if (!(await agenteAbilitato(supabase))) return nonAbilitato();

      if (!invioConsentito()) {
        return errore(
          "L'invio di email da parte dell'AI è spento su questo gestionale. " +
            "Si accende impostando AGENT_EMAIL_ENABLED sulle funzioni del progetto. " +
            "Nel frattempo posso preparare il testo, e lo mandate voi.",
        );
      }

      const risposta = await fetch(`${supabaseProjectUrl().replace(/\/+$/, "")}/functions/v1/email-send`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${ctx.getToken()}`,
          apikey: supabasePublishableKey(),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          contactId: contattoId,
          subject: oggetto,
          body: testo,
          dealId: trattativaId,
        }),
      });

      const esito = (await risposta.json().catch(() => null)) as
        | { ok?: boolean; error?: string; inviataA?: string }
        | null;

      if (!risposta.ok || !esito?.ok) {
        // Il messaggio della porta è già scritto per un essere umano: si passa
        // così com'è, invece di tradurlo in "errore 409".
        return errore(esito?.error ?? `Invio non riuscito (${risposta.status}).`);
      }

      return {
        content: [{ type: "text", text: `Email inviata a ${esito.inviataA}.` }],
        structuredContent: { inviataA: esito.inviataA },
      };
    } catch (err) {
      return errore(err instanceof Error ? err.message : String(err));
    }
  },
});
