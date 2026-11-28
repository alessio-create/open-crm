// Resend: il primo strumento esterno che colleghiamo.
//
// Nessun import, di proposito: usa solo `fetch`, che esiste sia in Deno sia in
// Node. Così questo file si può provare con i test dell'applicazione, senza
// montare un runtime Deno per verificare due condizioni.

export interface SegretiResend {
  api_key: string;
  /** L'indirizzo da cui parte la posta. */
  from: string;
}

export type EsitoValidazione =
  | { ok: true; account: string; meta: Record<string, unknown> }
  | { ok: false; error: string };

const DOMINIO_DI_PROVA = "resend.dev";

/**
 * Chiede a Resend se la chiave vale, PRIMA di salvarla.
 *
 * Senza questo passo si salva una chiave sbagliata, l'interfaccia dice
 * "collegato", e il guasto salta fuori settimane dopo quando la prima email
 * non parte — quando nessuno collega più le due cose.
 *
 * `f` è iniettabile solo per i test: in produzione è il `fetch` vero.
 */
export async function valida(
  s: SegretiResend,
  f: typeof fetch = fetch,
): Promise<EsitoValidazione> {
  const chiave = s.api_key?.trim() ?? "";
  const mittente = s.from?.trim() ?? "";

  if (!chiave.startsWith("re_")) {
    return { ok: false, error: "Questa non sembra una chiave Resend: iniziano tutte con «re_»." };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(estraiEmail(mittente))) {
    return { ok: false, error: "L'indirizzo del mittente non è valido." };
  }

  let risposta: Response;
  try {
    risposta = await f("https://api.resend.com/domains", {
      headers: { authorization: `Bearer ${chiave}` },
    });
  } catch {
    return { ok: false, error: "Non riusciamo a raggiungere Resend. Riprovate fra poco." };
  }

  // 4xx = la chiave è sbagliata, e riprovare non serve a niente. 5xx = è
  // Resend ad avere un problema, e riprovare ha senso. Dire «riprovate» a chi
  // ha incollato una chiave sbagliata lo manda a premere lo stesso bottone
  // all'infinito, convinto che sia un guasto passeggero.
  if (risposta.status >= 400 && risposta.status < 500) {
    return { ok: false, error: "Chiave rifiutata da Resend: controllate di averla copiata per intero." };
  }
  if (!risposta.ok) {
    return { ok: false, error: `Resend non risponde (${risposta.status}). Riprovate fra poco.` };
  }

  // Quali domini sono davvero verificati: è l'informazione che dice al cliente
  // se può scrivere dal suo indirizzo o solo da quello di prova.
  let verificati: string[] = [];
  try {
    const corpo = (await risposta.json()) as { data?: { name?: string; status?: string }[] };
    verificati = (corpo.data ?? [])
      .filter((d) => d.status === "verified")
      .map((d) => d.name ?? "")
      .filter(Boolean);
  } catch {
    // Un corpo illeggibile non invalida la chiave: la chiamata è andata bene.
    verificati = [];
  }

  const dominioMittente = estraiEmail(mittente).split("@")[1] ?? "";
  const dominioOk = verificati.includes(dominioMittente);

  return {
    ok: true,
    // Quello che il cliente riconosce a colpo d'occhio.
    account: dominioOk ? dominioMittente : DOMINIO_DI_PROVA,
    meta: {
      from: mittente,
      dominio_verificato: dominioOk,
      domini_verificati: verificati,
    },
  };
}

/** Da "Studio Rossi <info@rossi.it>" tira fuori "info@rossi.it". */
export function estraiEmail(mittente: string): string {
  const conNome = mittente.match(/<([^>]+)>/);
  return (conNome ? conNome[1] : mittente).trim();
}
