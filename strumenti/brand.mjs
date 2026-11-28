#!/usr/bin/env node
// Vestire un cliente: da starter a prodotto suo, in un comando.
//
// PERCHE' ESISTE. Vestire un cliente tocca cinque file, e sono cinque
// occasioni di sbagliare in modo che non si nota: `.env` che punta a un
// progetto e `config.toml` a un altro (successo davvero: si pubblicava sul
// database sbagliato), l'import del marchio in `main.tsx` lasciato su
// `esempio`, il nome del pacchetto rimasto quello del template. Nessuna di
// queste cose fa rumore.
//
// Non fa magie: scrive esattamente le stesse righe che scriveresti a mano,
// tutte insieme e senza dimenticarne una. Poi tocca al collaudo dire se il
// resto — database, segreti, impostazioni — è a posto.
//
// USO:
//   node strumenti/brand.mjs \
//     --nome "Acme CRM" --sigla A \
//     --promessa "Il gestionale di Acme" \
//     --email info@acme.example \
//     --ref abcdefghijklmnop \
//     --chiave sb_publishable_... \
//     --colore "#0f766e"
//
// Il colore è quello principale del cliente, in esadecimale: da lì escono il
// primario, l'anello del focus e le superfici tenui. Gli altri token restano
// quelli dello starter finché non li si tocca a mano.

import fs from "node:fs";
import path from "node:path";

const RADICE = process.cwd();

// ─── Gli argomenti ──────────────────────────────────────────────────────────
const arg = (nome) => {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const dati = {
  nome: arg("nome"),
  sigla: arg("sigla"),
  promessa: arg("promessa"),
  email: arg("email"),
  ref: arg("ref"),
  chiave: arg("chiave"),
  colore: arg("colore") ?? "#4f46e5",
};

const mancanti = ["nome", "sigla", "promessa", "email", "ref", "chiave"].filter((k) => !dati[k]);
if (mancanti.length) {
  console.error(`\nMancano: ${mancanti.map((m) => "--" + m).join(", ")}\n`);
  console.error("Esempio:");
  console.error(`  node strumenti/brand.mjs --nome "Acme CRM" --sigla A \\`);
  console.error(`    --promessa "Il gestionale di Acme" --email info@acme.example \\`);
  console.error(`    --ref abcdefghijklmnop --chiave sb_publishable_xxx --colore "#0f766e"\n`);
  process.exit(2);
}

if (dati.sigla.length > 2) {
  console.error("La sigla sta nel quadratino del logo: una o due lettere, non di più.");
  process.exit(2);
}

// `slug` è il nome del file del marchio e del pacchetto npm.
const slug = dati.nome
  .toLowerCase()
  .normalize("NFD")
  .replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

// ─── Dal colore ai token ────────────────────────────────────────────────────
// I token sono in HSL senza funzione (è il formato che Tailwind si aspetta
// dentro hsl(var(--x))), quindi l'esadecimale va convertito.
function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) {
    console.error(`«${hex}» non è un colore esadecimale a sei cifre, tipo #0f766e.`);
    process.exit(2);
  }
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

const c = hexToHsl(dati.colore);
// Il testo sopra il colore principale: bianco se il colore è scuro, quasi nero
// se è chiaro. Meglio deciderlo che lasciare un bianco fisso su un giallo.
const suPrimario = c.l > 62 ? `${c.h} 30% 12%` : "0 0% 100%";

// In tema scuro lo stesso colore va schiarito, altrimenti sparisce sul fondo
// nero: si tiene la tinta, si alza la luminosità e si smorza appena la
// saturazione. Senza questo passaggio il cliente in tema scuro vedeva ancora
// il colore dello starter — un difetto che non si nota perché quasi nessuno
// apre il tema scuro il primo giorno.
const scuroL = Math.min(78, Math.max(58, c.l + 26));
const scuroS = Math.max(45, Math.min(92, c.s));

// ─── Le scritture ───────────────────────────────────────────────────────────
const scritture = [];
function scrivi(rel, contenuto) {
  fs.writeFileSync(path.join(RADICE, rel), contenuto, "utf8");
  scritture.push(rel);
}
function leggi(rel) {
  return fs.readFileSync(path.join(RADICE, rel), "utf8");
}

// 1. L'identità
scrivi(
  "src/prodotto.ts",
  `// prodotto.ts — l'identità dell'OS, in un posto solo.
//
// Scritto da strumenti/brand.mjs. Da qui escono il nome nella barra
// laterale, la pagina di accesso, il titolo della scheda del browser,
// l'icona della linguetta e la vetrina.
//
// Regola dello starter: nessun componente deve avere il nome di un prodotto
// scritto dentro. Se vi tocca cercarlo altrove, è un buco dello starter —
// segnalatelo invece di ricopiarlo.

export const PRODOTTO = {
  /** Il nome che si legge nella barra laterale e nella pagina di accesso. */
  nome: ${JSON.stringify(dati.nome)},
  /** La sigla per il quadratino del logo e per l'icona della linguetta. */
  sigla: ${JSON.stringify(dati.sigla)},
  /** Una riga: cos'è, detto al cliente. Titolo del browser e pagina vetrina. */
  promessa: ${JSON.stringify(dati.promessa)},
  /** Dove scrive chi ha bisogno di aiuto. */
  emailSupporto: ${JSON.stringify(dati.email)},
  /** Chi l'ha costruito. Compare in fondo alla pagina di accesso. */
  costruitoDa: "Open source, MIT",
} as const;
`,
);

// 2. Il marchio, ricalcato su esempio.css così le note restano
// Si ricalca `esempio.css` invece di generarlo da zero, così le note tecniche
// che ci sono dentro — perché niente @layer, perché `.force-light` — restano
// dove servono. Le prime due righe sono le uniche che identificano il cliente.
// Il file ha DUE blocchi, `:root` e `.dark`, e vanno riscritti tutti e due:
// sostituire solo la prima occorrenza di ogni token lascerebbe il tema scuro
// coi colori dello starter. Si tagliano quindi in due e si trattano a parte.
const sorgente = leggi("src/marchio/esempio.css");
const taglio = sorgente.indexOf(".dark {");
if (taglio < 0) {
  console.error("src/marchio/esempio.css non ha il blocco .dark: lo starter è cambiato, aggiornate questo script.");
  process.exit(2);
}

// I neutri prendono la tinta del cliente, appena accennata: un grigio
// esattamente neutro accanto a un colore saturo si legge come non scelto.
const tinge = (testo, t) =>
  testo
    .replace(/--primary:\s*[^;]+;/, `--primary: ${t.primary};`)
    .replace(/--primary-foreground:\s*[^;]+;/, `--primary-foreground: ${t.suPrimario};`)
    .replace(/--ring:\s*[^;]+;/, `--ring: ${t.primary};`)
    .replace(/--secondary:\s*[^;]+;/, `--secondary: ${t.superficie};`)
    .replace(/--secondary-foreground:\s*[^;]+;/, `--secondary-foreground: ${t.suSuperficie};`)
    .replace(/--accent:\s*[^;]+;/, `--accent: ${t.superficie};`)
    .replace(/--accent-foreground:\s*[^;]+;/, `--accent-foreground: ${t.suSuperficie};`)
    .replace(/--muted:\s*[^;]+;/, `--muted: ${t.superficie};`)
    .replace(/--muted-foreground:\s*[^;]+;/, `--muted-foreground: ${t.tenue};`)
    .replace(/--border:\s*[^;]+;/, `--border: ${t.riga};`)
    .replace(/--input:\s*[^;]+;/, `--input: ${t.riga};`);

const chiaro = tinge(sorgente.slice(0, taglio), {
  primary: `${c.h} ${c.s}% ${c.l}%`,
  suPrimario,
  superficie: `${c.h} 20% 96%`,
  suSuperficie: `${c.h} 15% 15%`,
  tenue: `${c.h} 10% 45%`,
  riga: `${c.h} 12% 90%`,
}).replace(
  /^\/\* Marchio di esempio[^\n]*\n[^\n]*\n/,
  `/* Marchio di ${dati.nome}. Colore principale: ${dati.colore}\n   Scritto da strumenti/brand.mjs.\n`,
);

const scuro = tinge(sorgente.slice(taglio), {
  primary: `${c.h} ${scuroS}% ${scuroL}%`,
  suPrimario: `${c.h} 30% 10%`,
  superficie: `${c.h} 15% 18%`,
  suSuperficie: "0 0% 98%",
  tenue: `${c.h} 10% 65%`,
  riga: `${c.h} 12% 22%`,
});

scrivi(`src/marchio/${slug}.css`, chiaro + scuro);

// 3. L'import in main.tsx
const main = leggi("src/main.tsx").replace(/marchio\/[\w-]+\.css/, `marchio/${slug}.css`);
scrivi("src/main.tsx", main);

// 4. Il progetto: .env e config.toml devono puntare allo STESSO
scrivi(
  ".env",
  `VITE_SUPABASE_PROJECT_ID=${dati.ref}\nVITE_SUPABASE_PUBLISHABLE_KEY=${dati.chiave}\nVITE_SUPABASE_URL=https://${dati.ref}.supabase.co\n`,
);
scrivi("supabase/config.toml", leggi("supabase/config.toml").replace(/project_id\s*=\s*"[^"]*"/, `project_id = "${dati.ref}"`));

// 5. Il nome del pacchetto
const pkg = JSON.parse(leggi("package.json"));
pkg.name = slug;
scrivi("package.json", JSON.stringify(pkg, null, 2) + "\n");

// 6. index.html: il titolo della scheda e l'anteprima dei link.
//    L'applicazione riscrive il titolo a runtime, ma chi incolla il link in
//    WhatsApp o in Slack non esegue il JS: legge questi tag così come sono, e
//    finora leggeva il nome dello starter.
scrivi(
  "index.html",
  leggi("index.html")
    .replace(/<title>[^<]*<\/title>/, `<title>${dati.nome}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${dati.nome}$2`),
);

// ─── Il referto ─────────────────────────────────────────────────────────────
console.log(`\n  ${dati.nome} vestito.\n`);
for (const s of scritture) console.log(`    scritto  ${s}`);
console.log(`
  Il vecchio src/marchio/esempio.css resta dov'è: serve al prossimo cliente.

  ADESSO, e in quest'ordine:
    supabase link --project-ref ${dati.ref}
    supabase db push
    supabase functions deploy mcp && supabase functions deploy integrations
    supabase functions deploy team-invite && supabase functions deploy email-send
    supabase functions deploy lead-in
    supabase secrets set INTEGRATION_ENC_KEY=$(openssl rand -base64 32)
    supabase secrets set APP_URL=https://<dominio-del-cliente>
    supabase secrets set NOME_PRODOTTO="${dati.nome}"

  Poi il collaudo, che dirà cosa manca ancora:
    node strumenti/check-setup.mjs ${dati.ref}

  Restano a mano, e restano un giudizio: gli altri colori del marchio, il copy
  della vetrina, il mittente SMTP del cliente.
`);
