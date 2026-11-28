#!/usr/bin/env node
// Il collaudo del collegamento AI, fino in fondo.
//
// PERCHE' ESISTE. `check-setup.mjs` controlla che la scoperta risponda
// 200 e che il server OAuth sia acceso. Sono condizioni necessarie, non
// sufficienti: fra «la scoperta risponde» e «Claude riesce a lavorare» ci sono
// la registrazione del client, il consenso, lo scambio del codice, la verifica
// del token e il protocollo MCP. Ognuno di quei passaggi puo' rompersi da
// solo, e finora l'unico modo di scoprirlo era collegare Claude a mano.
//
// Questo programma fa esattamente quello che fa Claude, dall'inizio alla fine,
// e dice se ha funzionato. Serve a due cose: firmare una consegna, e avere una
// rete quando si tocca il trasporto MCP.
//
// USO:
//   node strumenti/check-mcp.mjs <ref> --app http://localhost:8080 \
//     --email titolare@studio.it --password "…"
//
// L'indirizzo dell'app deve essere quello dove gira davvero il gestionale:
// il server di autorizzazione ci rimanda per la pagina di consenso.

import crypto from "node:crypto";
import { chromium } from "@playwright/test";

const REF = process.argv[2];
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const APP = (arg("app") ?? "http://localhost:8080").replace(/\/+$/, "");
const EMAIL = arg("email");
const PASSWORD = arg("password");

if (!REF || !EMAIL || !PASSWORD) {
  console.error("\nUso: node strumenti/check-mcp.mjs <ref> --app <url> --email <email> --password <password>\n");
  process.exit(2);
}

const AUTH = `https://${REF}.supabase.co/auth/v1`;
const MCP = `https://${REF}.supabase.co/functions/v1/mcp`;
const RITORNO = `${APP}/oauth/ritorno-di-collaudo`;

const passi = [];
function passo(nome, ok, dettaglio) {
  passi.push({ nome, ok, dettaglio });
  console.log(`  ${ok ? " ok " : " NO "} ${nome}${dettaglio ? `  ·  ${dettaglio}` : ""}`);
}

console.log(`\n  Collaudo del collegamento AI — ${REF}\n`);

// ─── 1. La scoperta, senza token ────────────────────────────────────────────
let risorsa = null;
try {
  const r = await fetch(`${MCP}/.well-known/oauth-protected-resource`);
  risorsa = r.ok ? await r.json() : null;
  passo("scoperta della risorsa protetta", r.status === 200, `HTTP ${r.status}`);
} catch (e) {
  passo("scoperta della risorsa protetta", false, String(e.message).slice(0, 80));
}

// La 401 deve indicare DOVE si chiede il permesso, altrimenti un client non sa
// nemmeno da che parte cominciare.
try {
  const r = await fetch(MCP, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  const sfida = r.headers.get("www-authenticate") ?? "";
  passo("senza token risponde 401", r.status === 401, `HTTP ${r.status}`);
  passo("la 401 dice dove chiedere il permesso", sfida.includes("resource_metadata"), sfida.slice(0, 90) || "(intestazione assente)");
} catch (e) {
  passo("senza token risponde 401", false, String(e.message).slice(0, 80));
}

// ─── 2. Registrazione dinamica ──────────────────────────────────────────────
let clientId = null;
try {
  const r = await fetch(`${AUTH}/oauth/clients/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "Collaudo del collegamento",
      redirect_uris: [RITORNO],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const j = await r.json();
  clientId = j.client_id ?? null;
  passo("registrazione dinamica del client", !!clientId, clientId ? clientId.slice(0, 8) + "…" : JSON.stringify(j).slice(0, 90));
} catch (e) {
  passo("registrazione dinamica del client", false, String(e.message).slice(0, 80));
}

// ─── 3. Consenso, in un browser vero ────────────────────────────────────────
let codice = null;
const verifier = crypto.randomBytes(48).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const stato = crypto.randomBytes(12).toString("hex");

if (clientId) {
  const url = new URL(`${AUTH}/oauth/authorize`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", RITORNO);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", stato);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");

  const browser = await chromium.launch();
  try {
    const pagina = await (await browser.newContext({ locale: "it-IT" })).newPage();
    pagina.on("framenavigated", (f) => {
      if (f === pagina.mainFrame() && f.url().startsWith(RITORNO)) {
        const u = new URL(f.url());
        if (u.searchParams.get("state") === stato) codice = u.searchParams.get("code");
      }
    });

    await pagina.goto(`${APP}/auth`, { waitUntil: "networkidle" });
    await pagina.fill('input[type="email"]', EMAIL);
    await pagina.fill('input[type="password"]', PASSWORD);
    await pagina.click('button[type="submit"]');
    await pagina.waitForTimeout(4000);
    passo("accesso al gestionale", !/\/auth/.test(pagina.url()), pagina.url().replace(APP, ""));

    await pagina.goto(url.toString(), { waitUntil: "networkidle" }).catch(() => {});
    await pagina.waitForTimeout(2500);
    const suConsenso = /\/oauth\/consenso/.test(pagina.url());
    passo("il server rimanda alla pagina di consenso", suConsenso, pagina.url().replace(APP, "").slice(0, 60));

    const approva = pagina.getByRole("button", { name: /Autorizz|Approva|Consent/i });
    if (await approva.count()) {
      await approva.first().click();
      await pagina.waitForTimeout(3500);
    }
    passo("consenso dato, codice ricevuto", !!codice, codice ? codice.slice(0, 10) + "…" : "nessun codice");
  } finally {
    await browser.close();
  }
}

// ─── 4. Il token ────────────────────────────────────────────────────────────
let token = null;
if (codice) {
  const r = await fetch(`${AUTH}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: codice,
      redirect_uri: RITORNO,
      client_id: clientId,
      code_verifier: verifier,
    }),
  });
  const j = await r.json();
  token = j.access_token ?? null;
  passo("scambio del codice per un token", !!token, token ? `scade fra ${j.expires_in}s` : JSON.stringify(j).slice(0, 90));
}

// ─── 5. Il protocollo ───────────────────────────────────────────────────────
async function rpc(metodo, params) {
  const r = await fetch(MCP, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: Math.floor(Date.now() % 100000), method: metodo, params }),
  });
  const testo = await r.text();
  // Il trasporto puo' rispondere in SSE: si prende la riga `data:`.
  const riga = testo.split("\n").find((l) => l.startsWith("data:"));
  try { return { stato: r.status, corpo: JSON.parse(riga ? riga.slice(5).trim() : testo) }; }
  catch { return { stato: r.status, corpo: null, grezzo: testo.slice(0, 200) }; }
}

let strumenti = [];
if (token) {
  const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "collaudo", version: "1" } });
  passo("initialize", init.stato === 200 && !!init.corpo?.result, init.corpo?.result?.serverInfo?.name ?? init.grezzo ?? "");

  const lista = await rpc("tools/list", {});
  strumenti = lista.corpo?.result?.tools ?? [];
  passo("tools/list", strumenti.length > 0, `${strumenti.length} strumenti`);

  // Ogni strumento deve dichiarare uno schema degli argomenti: senza, un
  // client non sa come chiamarlo e li mostra come inutilizzabili.
  // `strumenti.length > 0` non è pedanteria: senza, questo controllo passava
  // anche con l'elenco vuoto — ed è successo davvero, mascherando un guasto.
  const senzaSchema = strumenti.filter((t) => !t.inputSchema || t.inputSchema.type !== "object");
  passo("ogni strumento dichiara i suoi argomenti", strumenti.length > 0 && senzaSchema.length === 0,
    senzaSchema.length ? `senza schema: ${senzaSchema.map((t) => t.name).join(", ")}` : `tutti e ${strumenti.length}`);

  // E lo schema dev'essere GIUSTO, non solo presente: si guarda un campo di
  // cui si conosce la forma. Uno schema convertito male pubblica argomenti
  // che il client poi non riesce a compilare.
  const registra = strumenti.find((t) => t.name === "log_activity");
  const tipo = registra?.inputSchema?.properties?.tipo;
  const attesi = ["call", "email", "meeting", "note"];
  passo("gli argomenti sono descritti per bene", JSON.stringify(tipo?.enum) === JSON.stringify(attesi),
    tipo ? `log_activity.tipo = ${JSON.stringify(tipo.enum ?? tipo)}` : "campo «tipo» assente");

  const somma = await rpc("tools/call", { name: "pipeline_summary", arguments: {} });
  const testo = somma.corpo?.result?.content?.[0]?.text ?? "";
  let dati = null;
  try { dati = JSON.parse(testo); } catch { /* non e' JSON */ }
  passo("tools/call · pipeline_summary", !!dati?.pipeline,
    dati ? `«${dati.pipeline}» · ${dati.trattativeTotali} trattative · ${dati.valoreTotale} €` : testo.slice(0, 90));

  // Uno strumento inventato non deve far esplodere il server — ma nemmeno
  // rispondere che è andato tutto bene. Guardare solo il codice HTTP non
  // basta: il protocollo segnala l'errore DENTRO la risposta.
  const finto = await rpc("tools/call", { name: "strumento_che_non_esiste", arguments: {} });
  const rifiutato = !!finto.corpo?.error || finto.corpo?.result?.isError === true;
  passo("uno strumento inesistente viene rifiutato, non assecondato", rifiutato,
    finto.corpo?.error?.message ?? (rifiutato ? "segnalato come errore" : "NON segnalato come errore"));
}

// ─── Il referto ─────────────────────────────────────────────────────────────
const falliti = passi.filter((p) => !p.ok).length;
if (strumenti.length) console.log(`\n  strumenti pubblicati: ${strumenti.map((t) => t.name).join(", ")}`);
console.log(
  falliti === 0
    ? `\n  ${passi.length} passaggi, tutti superati. Claude puo' collegarsi.\n`
    : `\n  ${falliti} passaggi su ${passi.length} NON superati.\n`,
);
process.exit(falliti === 0 ? 0 : 1);
