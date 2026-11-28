// L'OS come strumento per un agente.
//
// Questo è il pezzo che rende vero il nome "AI OS": il gestionale non si
// clicca soltanto, si può interrogare e guidare — da Claude o da qualunque
// altro client MCP. "Cosa devo richiamare oggi", "sposta la trattativa Rossi
// in negoziazione", "com'è messa la pipeline questo mese".
//
// La sicurezza non è un ripensamento: il token si verifica contro le chiavi
// pubbliche dell'emittente Supabase, e ogni strumento lavora col token di CHI
// chiama (vedi `supabaseForUser` in supabase.ts). L'agente non può quindi
// vedere o toccare niente che la persona collegata non potrebbe già fare a
// mano: la RLS resta l'unica autorità. Nessuno strumento usa mai la chiave di
// servizio.
//
// Gli strumenti stanno qui e non in `src/` di proposito: sono codice di
// server, il browser non li importa mai. Così non serve nessun plugin di
// build che li impacchetti, e non c'è un file generato da tenere allineato.
//
// Il trasporto è l'SDK ufficiale del protocollo, chiamato direttamente. Fino
// al 06/09/2026 passava da un involucro di terzi: vedi trasporto.ts per il
// perché è stato tolto.

import {
  McpServer,
  WebStandardStreamableHTTPServerTransport,
  fromJsonSchema,
} from "npm:@modelcontextprotocol/server@2.0.0";

import type { ToolContext, ToolDefinition } from "./define.ts";
import { formaToJsonSchema } from "./schema.ts";
import { conCors, metadatiRisorsa, nonAutorizzato, preflight, verificaToken } from "./trasporto.ts";

import listDeals from "./tools/list-deals.ts";
import getDeal from "./tools/get-deal.ts";
import createDeal from "./tools/create-deal.ts";
import moveDeal from "./tools/move-deal.ts";
import logActivity from "./tools/log-activity.ts";
import pipelineSummary from "./tools/pipeline-summary.ts";
import listCompanies from "./tools/list-companies.ts";
import listTasks from "./tools/list-tasks.ts";
import sendEmail from "./tools/send-email.ts";

// Il nome del prodotto per il cliente. Cambialo insieme a src/prodotto.ts:
// qui non si può importare quel file (è codice del browser, con l'alias @).
const NOME_PRODOTTO = Deno.env.get("NOME_PRODOTTO") ?? "Open CRM";

const STRUMENTI: ToolDefinition[] = [
  listDeals,
  getDeal,
  createDeal,
  moveDeal,
  logActivity,
  pipelineSummary,
  listCompanies,
  listTasks,
  sendEmail,
];

const ISTRUZIONI =
  "Strumenti del gestionale: leggere e cercare trattative, aprirne una per intero, crearne di nuove, " +
  "spostarle di stadio, registrare chiamate ed email, riassumere la pipeline con la previsione pesata, " +
  "cercare aziende e contatti, e sapere cosa c'è da fare. Se l'amministratore lo ha acceso, può anche " +
  "mandare un'email a un contatto della rubrica: mai a un indirizzo scritto a mano. " +
  "Ogni chiamata agisce come l'utente collegato.";

/**
 * Un server per richiesta, col token di quella richiesta dentro.
 *
 * Non è un'inefficienza da sistemare: è quello che rende impossibile servire
 * una richiesta col token di un'altra. Una funzione edge nasce e muore a ogni
 * chiamata, quindi non c'è niente da riusare e niente da sporcare.
 */
function costruisciServer(token: string): McpServer {
  const server = new McpServer({
    name: "open-crm",
    title: `${NOME_PRODOTTO} — strumenti`,
    version: "0.1.0",
    instructions: ISTRUZIONI,
  });

  const ctx: ToolContext = {
    getToken: () => token,
    isAuthenticated: () => true,
  };

  for (const strumento of STRUMENTI) {
    server.registerTool(
      strumento.name,
      {
        title: strumento.title,
        description: strumento.description,
        inputSchema: fromJsonSchema(formaToJsonSchema(strumento.inputSchema)),
        annotations: strumento.annotations,
      },
      // `never` è la firma di ToolDefinition: gli argomenti li ha già
      // validati lo schema qui sopra, e il tipo vero lo conosce lo strumento.
      async (argomenti: unknown) => await strumento.handler(argomenti as never, ctx),
    );
  }

  return server;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  // La scoperta arriva SENZA token, per definizione: è la richiesta con cui un
  // client chiede a chi deve rivolgersi. Va servita prima di qualunque
  // controllo, o il collegamento non parte nemmeno.
  if (new URL(req.url).pathname.endsWith("/.well-known/oauth-protected-resource")) {
    return metadatiRisorsa(NOME_PRODOTTO);
  }

  const token = await verificaToken(req);
  if (!token) return nonAutorizzato();

  const trasporto = new WebStandardStreamableHTTPServerTransport({
    // Senza sessioni: ogni richiesta è indipendente, che è l'unico modo
    // sensato dentro una funzione che non sopravvive alla risposta.
    sessionIdGenerator: undefined,
  });

  const server = costruisciServer(token);
  await server.connect(trasporto);

  // Niente `finally { server.close() }`: la risposta è uno stream ancora da
  // scrivere quando `handleRequest` ritorna, e chiudere il server lì lo
  // troncava — 200, `content-type: text/event-stream`, corpo vuoto. Un
  // fallimento che non somiglia a un errore. L'isolate muore con la
  // richiesta, quindi non c'è niente da liberare a mano.
  return conCors(await trasporto.handleRequest(req));
});
