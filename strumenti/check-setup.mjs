#!/usr/bin/env node
// Il collaudo di consegna: dice se questa installazione è pronta per il cliente.
//
// PERCHE' ESISTE. Vestire un cliente nuovo richiede una ventina di passaggi
// sparsi fra il repo, il database, le impostazioni di autenticazione, i
// segreti e le funzioni. Il problema non è che siano tanti: è che quasi tutti
// FALLISCONO IN SILENZIO. Il server OAuth spento non dà errore, dà un 404 che
// il client MCP traduce in un messaggio opaco. Un segreto mancante non rompe
// il deploy: rompe la prima email, settimane dopo. Uno stadio senza `esito`
// non rompe niente — lascia solo il tasso di successo a 0% per sempre.
//
// Una lista scritta in un documento non li avrebbe intercettati, perché una
// lista la si legge la prima volta e poi la si ricorda a memoria, male. Questo
// invece è un programma: o passa, o dice esattamente cosa manca e come si
// aggiusta.
//
// USO:  node strumenti/check-setup.mjs <riferimento-progetto>
//       (il riferimento è la parte prima di .supabase.co)
//
// Il token di gestione si legge da SUPABASE_ACCESS_TOKEN (lo stesso del CLI
// di Supabase). Serve solo quello: tutto il resto lo scopre da sé.

import fs from "node:fs";
import path from "node:path";

const REF = process.argv[2] || leggiRefDalRepo();
const RADICE = path.resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (!REF) {
  console.error("Serve il riferimento del progetto: node strumenti/check-setup.mjs <ref>");
  process.exit(2);
}

const TOKEN = leggiToken();
const API = `https://api.supabase.com/v1/projects/${REF}`;
const PUBBLICO = `https://${REF}.supabase.co`;

// ─── Il registro degli esiti ────────────────────────────────────────────────
const esiti = [];
// `rimedio` si stampa SOLO quando il controllo fallisce: un referto che
// suggerisce come aggiustare venti cose già a posto non lo legge nessuno.
// `nota` è per il caso diverso — il controllo passa, ma c'è qualcosa da
// sapere comunque (la conferma email spenta va bene per una prova e non per
// un cliente vero).
function esito(sezione, nome, ok, dettaglio, rimedio, nota) {
  esiti.push({ sezione, nome, ok, dettaglio, rimedio, nota });
}

function leggiToken() {
  const t = process.env.SUPABASE_ACCESS_TOKEN;
  if (!t) {
    console.error("Manca SUPABASE_ACCESS_TOKEN.");
    console.error("Si prende da supabase.com/dashboard/account/tokens: SUPABASE_ACCESS_TOKEN=sbp_... npm run check");
    process.exit(2);
  }
  return t.trim();
}

function leggiRefDalRepo() {
  // Ricaduta comoda: se non lo passi, lo prende dal .env del repo.
  try {
    const env = fs.readFileSync(path.join(process.cwd(), ".env"), "utf8");
    const m = env.match(/VITE_SUPABASE_URL\s*=\s*https:\/\/([a-z0-9]+)\.supabase\.co/i);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

async function gestione(percorso, opzioni = {}) {
  const r = await fetch(`${API}${percorso}`, {
    ...opzioni,
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", ...(opzioni.headers || {}) },
  });
  if (!r.ok) throw new Error(`${percorso} -> ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

const sql = (query) => gestione("/database/query", { method: "POST", body: JSON.stringify({ query }) });

// ─── 1. Il database ─────────────────────────────────────────────────────────
const TABELLE_ATTESE = [
  "profiles", "user_roles", "companies", "contacts", "pipelines", "pipeline_stages",
  "deals", "activities", "tasks", "notifications", "email_templates",
  "integration", "integration_secret", "agente_collegamento",
];

const FUNZIONI_ATTESE = [
  ["has_role", "la usano TUTTE le policy: senza, la RLS non distingue un amministratore"],
  ["gestisci_nuovo_utente", "crea il profilo e nomina il primo amministratore"],
  ["seed_default_pipeline", "il bottone «Crea la pipeline» della prima schermata"],
  ["avg_sales_cycle", "la scheda «Durata media» della Panoramica"],
  ["agente_visto", "l'interruttore per-persona del collegamento AI"],
];

async function verificaDatabase() {
  const S = "Database";

  const tabelle = await sql(`
    select c.relname as nome, c.relrowsecurity as rls,
           (select count(*) from pg_policy p where p.polrelid = c.oid) as policy
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname;`);

  const presenti = new Set(tabelle.map((t) => t.nome));
  const mancanti = TABELLE_ATTESE.filter((t) => !presenti.has(t));
  esito(S, `le ${TABELLE_ATTESE.length} tabelle`, mancanti.length === 0,
    mancanti.length ? `mancano: ${mancanti.join(", ")}` : `tutte presenti (${presenti.size} in totale)`,
    "supabase db push");

  const senzaRls = tabelle.filter((t) => !t.rls).map((t) => t.nome);
  esito(S, "RLS accesa ovunque", senzaRls.length === 0,
    senzaRls.length ? `spenta su: ${senzaRls.join(", ")}` : "nessuna tabella scoperta",
    "alter table public.<tabella> enable row level security;");

  // La regola che rende inutile rubare la chiave dal browser: la tabella dei
  // segreti ha la RLS accesa e ZERO policy, quindi non la legge nessuno
  // tranne il ruolo di servizio. Una policy in più qui è un disastro
  // silenzioso, non un errore.
  const segreti = tabelle.find((t) => t.nome === "integration_secret");
  esito(S, "i segreti sono irraggiungibili dal browser",
    !!segreti && segreti.rls && Number(segreti.policy) === 0,
    segreti ? `RLS ${segreti.rls ? "accesa" : "SPENTA"}, ${segreti.policy} policy (devono essere 0)` : "tabella assente",
    "drop policy <nome> on public.integration_secret;  -- nessuna policy, mai");

  const funzioni = await sql(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public';`);
  const nomiF = new Set(funzioni.map((f) => f.proname));
  for (const [nome, aCosaServe] of FUNZIONI_ATTESE) {
    esito(S, `funzione ${nome}`, nomiF.has(nome), nomiF.has(nome) ? aCosaServe : `ASSENTE — ${aCosaServe}`,
      "supabase db push  (i tipi generati descrivono le tabelle, NON le funzioni: qui il compilatore non aiuta)");
  }

  const trigger = await sql(`select tgname from pg_trigger where tgname in ('al_nuovo_utente') and not tgisinternal;`);
  esito(S, "il profilo nasce con l'utente", trigger.length > 0,
    trigger.length ? "trigger al_nuovo_utente presente" : "ASSENTE: chi si registra non ha profilo né ruolo",
    "supabase db push");

  const realtime = await sql(`
    select c.relname from pg_publication_rel pr
    join pg_class c on c.oid = pr.prrelid
    join pg_publication p on p.oid = pr.prpubid
    where p.pubname = 'supabase_realtime';`);
  const inTempo = new Set(realtime.map((r) => r.relname));
  const attese = ["deals", "activities", "notifications"];
  const fuori = attese.filter((t) => !inTempo.has(t));
  esito(S, "aggiornamenti in tempo reale", fuori.length === 0,
    fuori.length ? `fuori dalla pubblicazione: ${fuori.join(", ")} — l'interfaccia sembra viva e non lo è` : "deals, activities, notifications",
    "alter publication supabase_realtime add table public.<tabella>;");

  // Attenzione al nome: i TRIGGER si chiamano come il fatto che li scatena
  // (`trattativa_assegnata`), le FUNZIONI come ciò che fanno (`notifica_*`).
  // Cercare "notifica" fra i trigger non trova niente e fa gridare al lupo.
  const trigNotifiche = await sql(`
    select tgname from pg_trigger
    where not tgisinternal and tgname in ('trattativa_assegnata', 'attivita_registrata');`);
  esito(S, "le notifiche vengono davvero create", trigNotifiche.length === 2,
    trigNotifiche.length ? trigNotifiche.map((t) => t.tgname).join(", ") : "nessun trigger: il campanello resterà vuoto per sempre",
    "supabase db push");

  const admin = await sql(`select count(*)::int as n from public.user_roles where role = 'admin';`);
  esito(S, "esiste un amministratore", Number(admin[0].n) > 0,
    Number(admin[0].n) > 0 ? `${admin[0].n} amministratore/i` : "nessuno: Team e Invio email resteranno bloccati",
    "il primo che si registra lo diventa da solo; se il database esisteva prima, applicate la migrazione 20260907000000");

  // Gli stadi finali: se esiste una pipeline ma nessuno stadio porta l'esito,
  // il tasso di successo resta 0% e la durata media un trattino, per sempre.
  const stadi = await sql(`
    select count(*) filter (where esito = 'vinta')::int as vinte,
           count(*) filter (where esito = 'persa')::int as perse,
           (select count(*)::int from public.pipelines) as pipeline
    from public.pipeline_stages;`);
  const s = stadi[0];
  if (Number(s.pipeline) === 0) {
    esito(S, "stadi finali marcati", true, "nessuna pipeline ancora: si controlla dopo il primo accesso", "");
  } else {
    esito(S, "stadi finali marcati", Number(s.vinte) > 0 && Number(s.perse) > 0,
      `vinta: ${s.vinte}, persa: ${s.perse}` + (Number(s.vinte) && Number(s.perse) ? "" : " — i numeri della Panoramica resteranno a zero"),
      "update public.pipeline_stages set esito = 'vinta' where name = 'Vinta';  (e 'persa')");
  }
}

// ─── 2. L'autenticazione ────────────────────────────────────────────────────
async function verificaAuth(appUrl) {
  const S = "Accesso";
  const c = await gestione("/config/auth");

  // Senza queste tre, il collegamento dell'agente fallisce MUTO: la scoperta
  // OAuth risponde 404 e il client mostra un errore che non nomina la causa.
  esito(S, "server OAuth acceso", c.oauth_server_enabled === true,
    String(c.oauth_server_enabled), "PATCH /config/auth {\"oauth_server_enabled\": true}");
  esito(S, "registrazione dinamica dei client", c.oauth_server_allow_dynamic_registration === true,
    String(c.oauth_server_allow_dynamic_registration), "PATCH /config/auth {\"oauth_server_allow_dynamic_registration\": true}");
  esito(S, "pagina di consenso", c.oauth_server_authorization_path === "/oauth/consenso",
    c.oauth_server_authorization_path || "(vuoto)", "PATCH /config/auth {\"oauth_server_authorization_path\": \"/oauth/consenso\"}");

  // Il valore di APP_URL non si può leggere: l'API di gestione restituisce i
  // segreti con il valore già ridotto a impronta. Quindi il confronto si fa
  // fra `site_url` e la lista dei rimandi — che è comunque la coppia che deve
  // combaciare perché i link di invito funzionino.
  const lista = c.uri_allow_list || "";
  const sito = (c.site_url || "").replace(/\/$/, "");
  const coperto = !sito || lista.split(",").some((u) => u.trim().replace(/\/\*+$/, "").replace(/\/$/, "") === sito);
  esito(S, "l'indirizzo del sito è fra i rimandi autorizzati", coperto,
    coperto ? lista : `«${sito}» non è in «${lista}»: i link di invito e conferma porteranno altrove`,
    "Authentication → URL Configuration → Redirect URLs");

  const locale = /localhost|127\.0\.0\.1/.test(c.site_url || "");
  esito(S, "indirizzo del sito", !locale, c.site_url || "(vuoto)",
    "è ancora localhost: su un'installazione vera va messo il dominio del cliente");

  // Non è un difetto in sé: è una scelta, e va fatta sapendo cosa comporta.
  esito(S, "conferma via email", true,
    c.mailer_autoconfirm ? "spenta: si entra subito" : "accesa",
    "",
    c.mailer_autoconfirm
      ? "va bene per una prova, NON per un cliente vero: riaccendetela e configurate un mittente SMTP suo"
      : "ricordate il mittente SMTP del cliente: quello incluso in Supabase manda poche mail all'ora e finisce nello spam");
}

// ─── 3. Segreti e funzioni ──────────────────────────────────────────────────
async function verificaFunzioni() {
  const S = "Funzioni";
  const segreti = await gestione("/secrets");
  const nomi = new Set(segreti.map((s) => s.name));

  esito(S, "INTEGRATION_ENC_KEY", nomi.has("INTEGRATION_ENC_KEY"),
    nomi.has("INTEGRATION_ENC_KEY") ? "presente" : "assente: nessuno strumento esterno si collega",
    "supabase secrets set INTEGRATION_ENC_KEY=$(openssl rand -base64 32)  — cambiarla rende illeggibile ciò che è già custodito");
  esito(S, "APP_URL", nomi.has("APP_URL"),
    nomi.has("APP_URL") ? "presente" : "assente: gli invitati tornano su Supabase invece che nel gestionale",
    "supabase secrets set APP_URL=https://<dominio-del-cliente>");
  esito(S, "AGENT_EMAIL_ENABLED", true,
    nomi.has("AGENT_EMAIL_ENABLED") ? "impostata" : "non impostata",
    "",
    nomi.has("AGENT_EMAIL_ENABLED")
      ? "l'AI PUÒ spedire email: assicuratevi che il cliente lo sappia"
      : "l'AI non spedisce email, ed è il difetto giusto di partenza");

  const funzioni = await gestione("/functions");
  const perSlug = Object.fromEntries(funzioni.map((f) => [f.slug, f]));
  for (const slug of ["mcp", "integrations", "team-invite", "email-send", "lead-in"]) {
    const f = perSlug[slug];
    esito(S, `funzione ${slug}`, !!f && f.status === "ACTIVE",
      f ? f.status : "non pubblicata", `supabase functions deploy ${slug} --project-ref ${REF}`);
  }

  // La riga che è costata un'ora: col gateway acceso, la scoperta OAuth — che
  // per definizione arriva senza token — viene respinta PRIMA che la funzione
  // parta, e nei log non resta niente perché non è mai stata eseguita.
  // Due funzioni devono rispondere SENZA token, per ragioni diverse: la
  // scoperta OAuth dell'MCP arriva per definizione senza, e il webhook lo
  // chiamano n8n e Make, che di Supabase non sanno niente. In tutti e due i
  // casi il gateway respinge PRIMA che la funzione parta, e nei log non resta
  // niente perche' non e' mai stata eseguita: e' la riga che e' costata un'ora.
  for (const slug of ["mcp", "lead-in"]) {
    const f = perSlug[slug];
    esito(S, `${slug} risponde senza token`, !!f && f.verify_jwt === false,
      f ? `verify_jwt = ${f.verify_jwt}` : "assente",
      `in supabase/config.toml: [functions.${slug}] verify_jwt = false, poi ripubblicare`);
  }
}

// ─── 4. Le porte, viste da fuori ────────────────────────────────────────────
async function verificaPorte() {
  const S = "Porte";
  const scoperta = await fetch(`${PUBBLICO}/functions/v1/mcp/.well-known/oauth-protected-resource`).catch(() => null);
  esito(S, "scoperta MCP", scoperta?.status === 200, `HTTP ${scoperta?.status ?? "nessuna risposta"}`,
    "se è 401 il gateway sta respingendo prima della funzione: vedi verify_jwt");

  const senzaToken = await fetch(`${PUBBLICO}/functions/v1/email-send`, {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  }).catch(() => null);
  esito(S, "email-send rifiuta chi non è autenticato", senzaToken?.status === 401,
    `HTTP ${senzaToken?.status ?? "nessuna risposta"}`, "");
}

// ─── 5. Il repo punta a questo progetto? ──────────────────────────────────
function verificaRepo() {
  const S = "Repo";
  const leggi = (p) => { try { return fs.readFileSync(path.join(RADICE, p), "utf8"); } catch { return null; } };

  const conf = leggi("supabase/config.toml") || "";
  const refConf = (conf.match(/project_id\s*=\s*"([^"]*)"/) || [])[1];
  esito(S, "config.toml punta a questo progetto", refConf === REF,
    `${refConf || "(vuoto)"} contro ${REF}`, `project_id = "${REF}"`);

  const env = leggi(".env") || "";
  esito(S, ".env punta a questo progetto", env.includes(REF),
    env.includes(REF) ? "sì" : "no: l'app parla con un altro database", `VITE_SUPABASE_URL=${PUBBLICO}`);

}

// ─── Esecuzione ─────────────────────────────────────────────────────────────
console.log(`\n  Collaudo di consegna — progetto ${REF}\n`);

let appUrl = null;
try {
  const segreti = await gestione("/secrets");
  appUrl = (segreti.find((s) => s.name === "APP_URL") || {}).value || null;
} catch { /* lo dirà la sezione Funzioni */ }

for (const [nome, f] of [
  ["database", verificaDatabase],
  ["auth", () => verificaAuth(appUrl)],
  ["funzioni", verificaFunzioni],
  ["porte", verificaPorte],
  ["repo", async () => verificaRepo()],
]) {
  try {
    await f();
  } catch (e) {
    esito(nome, "controllo interrotto", false, String(e.message).slice(0, 200), "");
  }
}

// ─── Il referto ─────────────────────────────────────────────────────────────
let sezione = "";
let falliti = 0;
for (const e of esiti) {
  if (e.sezione !== sezione) {
    sezione = e.sezione;
    console.log(`\n  ${sezione}`);
  }
  const segno = e.ok ? "  ok  " : "  NO  ";
  if (!e.ok) falliti++;
  console.log(`${segno}${e.nome}${e.dettaglio ? `  ·  ${e.dettaglio}` : ""}`);
  if (!e.ok && e.rimedio) console.log(`        ↳ ${e.rimedio}`);
  if (e.nota) console.log(`        · ${e.nota}`);
}

console.log(
  falliti === 0
    ? `\n  ${esiti.length} controlli, tutti passati. L'installazione è consegnabile.\n`
    : `\n  ${falliti} controlli su ${esiti.length} NON passati. Sopra c'è cosa fare, riga per riga.\n`,
);
process.exit(falliti === 0 ? 0 : 1);
