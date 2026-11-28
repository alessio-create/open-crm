// Il trasporto: quello che sta fra un client MCP e i nostri strumenti.
//
// Faceva tutto un pacchetto di terzi, che era l'ultimo pezzo con il nome di
// un'altra azienda dentro un prodotto venduto come su misura — e, peggio, uno
// specificatore `npm:` che una funzione Deno riscarica a ogni partenza a
// freddo: se quel pacchetto fosse stato ritirato, si sarebbero rotti i deploy
// di ogni cliente gia' consegnato.
//
// Guardandolo da vicino, era un involucro sottile attorno a due librerie:
// l'SDK ufficiale del protocollo MCP e `jose` per verificare i token. Quindi
// qui non c'e' un trasporto riscritto a mano — ci sono le stesse due
// librerie, chiamate direttamente. Meno indirezione, non di piu'.
//
// Le tre cose che l'involucro faceva e che ora facciamo noi:
//   1. pubblicare i metadati della risorsa protetta, senza i quali un client
//      non sa nemmeno a chi chiedere il permesso;
//   2. rispondere 401 CON l'intestazione che dice dove chiederlo;
//   3. verificare il token contro le chiavi pubbliche dell'emittente.

import { createRemoteJWKSet, jwtVerify } from "npm:jose@^6.2.12";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, accept, mcp-session-id, mcp-protocol-version",
  "access-control-expose-headers": "mcp-session-id, www-authenticate",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
};

/** Il riferimento del progetto: e' l'emittente dei token che accettiamo. */
export function riferimentoProgetto(): string {
  return (
    Deno.env.get("SUPABASE_PROJECT_ID") ??
    (Deno.env.get("SUPABASE_URL") ?? "").replace(/^https:\/\//, "").split(".")[0]
  );
}

const ref = riferimentoProgetto();
export const EMITTENTE = `https://${ref}.supabase.co/auth/v1`;
export const RISORSA = `https://${ref}.supabase.co/functions/v1/mcp`;

// Le chiavi pubbliche si scaricano una volta e si tengono in memoria: `jose`
// le rinfresca da solo quando incontra un `kid` che non conosce, che e'
// esattamente cosa serve quando Supabase ruota la chiave.
const chiavi = createRemoteJWKSet(new URL(`${EMITTENTE}/.well-known/jwks.json`));

/**
 * Chi sta chiamando, se il token regge.
 *
 * Si verificano firma, emittente e destinatario. Non si guarda COME il token
 * e' stato ottenuto: un token di sessione del browser e uno rilasciato via
 * OAuth sono firmati dalla stessa chiave e valgono lo stesso, perche' chi ha
 * il primo puo' gia' fare tutto dall'applicazione. La barriera vera e'
 * un'altra e sta altrove: la RLS, e l'interruttore per persona in
 * `agente_visto`.
 */
export async function verificaToken(req: Request): Promise<string | null> {
  const intestazione = req.headers.get("authorization") ?? "";
  if (!intestazione.toLowerCase().startsWith("bearer ")) return null;
  const token = intestazione.slice(7).trim();
  if (!token) return null;

  try {
    await jwtVerify(token, chiavi, { issuer: EMITTENTE, audience: "authenticated" });
    return token;
  } catch {
    // Un token scaduto, contraffatto o di un altro progetto: non si distingue
    // il motivo verso l'esterno, sarebbe solo un aiuto a chi prova.
    return null;
  }
}

/** I metadati che dicono a un client dove chiedere il permesso. */
export function metadatiRisorsa(nomeProdotto: string): Response {
  return new Response(
    JSON.stringify({
      resource: RISORSA,
      authorization_servers: [EMITTENTE],
      bearer_methods_supported: ["header"],
      resource_name: `${nomeProdotto} — strumenti`,
    }),
    { headers: { ...CORS, "content-type": "application/json" } },
  );
}

/**
 * La 401 fatta bene.
 *
 * L'intestazione `WWW-Authenticate` con `resource_metadata` e' la riga che
 * trasforma un rifiuto in un invito: senza, un client riceve un no e non ha
 * modo di sapere da che parte cominciare. E' il pezzo di specifica che si
 * dimentica piu' facilmente, perche' tutto sembra funzionare finche' non
 * arriva un client che non e' gia' stato configurato a mano.
 */
export function nonAutorizzato(): Response {
  return new Response(JSON.stringify({ error: "unauthorized" }), {
    status: 401,
    headers: {
      ...CORS,
      "content-type": "application/json",
      "www-authenticate": `Bearer realm="mcp", resource_metadata="${RISORSA}/.well-known/oauth-protected-resource"`,
    },
  });
}

export function preflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: CORS }) : null;
}

/** Le intestazioni CORS da aggiungere a una risposta costruita altrove. */
export function conCors(risposta: Response): Response {
  const h = new Headers(risposta.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  return new Response(risposta.body, { status: risposta.status, statusText: risposta.statusText, headers: h });
}
