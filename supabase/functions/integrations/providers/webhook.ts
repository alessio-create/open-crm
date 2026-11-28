// Il webhook in entrata: il connettore universale.
//
// Gli altri fornitori si collegano custodendo una chiave che ci danno LORO.
// Questo fa il contrario: la chiave la generiamo noi, e la diamo a chi ci deve
// chiamare. È la differenza fra "andare a prendere" e "farsi portare".
//
// Serve perché la maggior parte degli strumenti non avrà mai un connettore
// nativo qui dentro, e non deve averlo: Meta Ads, un modulo sul sito, un
// centralino, un foglio di calcolo. Tutti sanno fare una POST, e n8n e Make
// esistono apposta per tradurre qualunque cosa in una POST. Un connettore
// nativo per ognuno sarebbe un lavoro infinito che invecchia da solo; una
// porta sola che accetta un lead è un lavoro finito.
//
// Nessun import, come per resend: solo `crypto`, che c'è sia in Deno sia in
// Node. Così questo file lo provano i test dell'applicazione.

export interface SegretiWebhook {
  /** Il gettone che chi chiama deve presentare. Lo generiamo noi. */
  token: string;
}

export type EsitoValidazione =
  | { ok: true; account: string; meta: Record<string, unknown> }
  | { ok: false; error: string };

const PREFISSO = "whk_";
/** 32 byte: abbastanza perché indovinarlo non sia una strategia. */
const BYTE = 32;

/**
 * Un gettone nuovo.
 *
 * Si rigenera anche per revocare: non esiste "sospendi". Chi lo aveva smette
 * di funzionare nel momento in cui se ne crea un altro, che è il
 * comportamento che uno si aspetta quando preme «rigenera».
 */
export function generaGettone(): string {
  const b = new Uint8Array(BYTE);
  crypto.getRandomValues(b);
  return PREFISSO + Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
}

/** Ha la forma giusta? È tutto ciò che si può controllare su un segreto nostro. */
export function valida(s: SegretiWebhook): EsitoValidazione {
  const t = s.token?.trim() ?? "";
  if (!t.startsWith(PREFISSO) || t.length !== PREFISSO.length + BYTE * 2) {
    return { ok: false, error: "Il gettone del webhook non ha la forma giusta: rigeneratelo." };
  }
  return {
    // Quello che il cliente riconosce nella scheda. Non è un indirizzo email
    // né un dominio: è la porta stessa.
    ok: true,
    account: "in entrata",
    meta: { percorso: "/functions/v1/lead-in" },
  };
}

/**
 * Confronto a tempo costante.
 *
 * Un `===` su una stringa esce al primo carattere diverso, e la differenza di
 * tempo dice a chi prova quanti caratteri ha indovinato. Con un gettone da 64
 * cifre non è un attacco realistico, ma costa quattro righe e toglie il
 * dubbio a chiunque legga questo file.
 */
export function gettoniUguali(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ── Leggere il corpo di chi ci chiama ──────────────────────────────────────
//
// Stanno qui e non dentro `lead-in` per una ragione sola: qui i test
// dell'applicazione le vedono. Dentro una funzione che chiama `Deno.serve`
// all'import non le proverebbe nessuno, e sono le due che sbagliano in
// silenzio su un nome storto o su un campo chiamato in inglese.

/** Il primo valore utile fra più nomi possibili dello stesso campo. */
export function primo(c: Record<string, unknown>, ...chiavi: string[]): string {
  for (const k of chiavi) {
    const v = c[k];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return "";
}

/**
 * "Maria Rossi" → nome e cognome; "Maria" → cognome vuoto.
 *
 * Lo schema vuole `first_name` e `last_name` non nulli, e chi manda un lead
 * quasi sempre ha un campo solo. Spezzare sull'ultimo spazio sbaglia su
 * "Maria De Rossi", ma sbaglia in modo leggibile: il cognome resta intero, e
 * chi guarda la scheda capisce e corregge in due secondi.
 */
export function spezzaNome(intero: string): { nome: string; cognome: string } {
  const p = intero.split(/\s+/).filter(Boolean);
  if (p.length === 0) return { nome: "Contatto", cognome: "" };
  if (p.length === 1) return { nome: p[0], cognome: "" };
  return { nome: p.slice(0, -1).join(" "), cognome: p[p.length - 1] };
}

/**
 * Un importo come lo scrive chi ci chiama, non come lo vuole `Number()`.
 *
 * `Number("1.500")` fa 1.5, e un lead da millecinquecento euro entra in
 * pipeline come uno da un euro e mezzo. Non fa rumore: la trattativa esiste,
 * il numero è solo sbagliato, e lo scopre solo chi somma la previsione a mano.
 *
 * La regola che distingue separatore da decimale è quella che usano le
 * persone: l'ULTIMO fra punto e virgola è il decimale se ha una o due cifre
 * dietro, altrimenti sono tutti separatori di migliaia.
 */
export function importo(grezzo: string): number {
  const s = (grezzo ?? "").replace(/[^\d.,-]/g, "").trim();
  if (!s) return 0;

  const ultimoPunto = s.lastIndexOf(".");
  const ultimaVirgola = s.lastIndexOf(",");
  const taglio = Math.max(ultimoPunto, ultimaVirgola);

  let intero = s;
  let decimali = "";
  if (taglio >= 0) {
    const dietro = s.length - taglio - 1;
    if (dietro >= 1 && dietro <= 2) {
      intero = s.slice(0, taglio);
      decimali = s.slice(taglio + 1);
    }
  }

  const n = Number(intero.replace(/[.,]/g, "") + (decimali ? "." + decimali : ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * I caratteri che LIKE tratta come jolly, resi letterali.
 *
 * `azienda` arriva da fuori, e in `ilike` un `%` non è un carattere: è «una
 * cosa qualsiasi». Un lead con `"azienda": "%"` si aggancerebbe alla prima
 * azienda che capita fra quelle del cliente, e la scheda risulterebbe di
 * qualcun altro. Qui serve un confronto fra nomi, non un modello.
 */
export function senzaJolly(s: string): string {
  return s.replace(/[\\%_]/g, "\\$&");
}

/**
 * Il nome da usare quando chi manda il lead non ne ha dato uno.
 *
 * Senza questo, `spezzaNome` riceve l'indirizzo email e in rubrica nasce una
 * persona che si chiama di nome «maria@esempio.it». Dalla parte davanti alla
 * chiocciola esce quasi sempre qualcosa di leggibile, e chi guarda la scheda
 * capisce cos'è successo invece di leggere un indirizzo dentro un campo nome.
 */
export function nomeDaEmail(email: string): string {
  const locale = (email.split("@")[0] ?? "").replace(/[._+-]+/g, " ").trim();
  if (!locale) return "";
  return locale.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase());
}
