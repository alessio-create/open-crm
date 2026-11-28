// La porta in entrata: un lead da fuori diventa una trattativa qui dentro.
//
//   POST https://<progetto>.supabase.co/functions/v1/lead-in
//   x-webhook-token: whk_…
//   { "nome": "Maria Rossi", "email": "…", "telefono": "…",
//     "azienda": "…", "note": "…", "valore": 1500, "origine": "Meta Ads" }
//
// Perché esiste: nessuno collegherà mai nativamente tutti gli strumenti da cui
// arriva un contatto — le inserzioni, il modulo del sito, il centralino, un
// foglio di calcolo. Ma tutti sanno fare una POST, e n8n e Make esistono
// apposta per tradurre qualunque cosa in una POST. Una porta sola è un lavoro
// finito; un connettore per fornitore è un lavoro che invecchia da solo.
//
// Aperta senza JWT (verify_jwt = false in config.toml), quindi l'unica cosa
// che la protegge è il gettone: sta cifrato in `integration_secret`, si
// confronta a tempo costante, e si revoca rigenerandolo dalle impostazioni.
//
// La regola di questo file, dopo la revisione del 07/09: **o entra tutto, o si
// dice che non è entrato**. Chi manda un lead da un'automazione non guarda
// nessuna schermata: se la risposta dice `ok`, per lui è arrivato. Un `ok` su
// un lead entrato a metà è peggio di un errore, perché nessuno lo cerca.

import { decryptToken } from "../_shared/gcrypto.ts";
import { json, preflight, serviceClient } from "../_shared/http.ts";
import {
  gettoniUguali,
  importo,
  nomeDaEmail,
  primo,
  senzaJolly,
  spezzaNome,
  type SegretiWebhook,
} from "../integrations/providers/webhook.ts";

/**
 * Quanto in là mettere la chiusura prevista di un lead appena arrivato.
 *
 * Non è un dettaglio estetico: la Previsione legge solo le trattative con una
 * data (`.not("close_date", "is", null)`), quindi un lead senza data non entra
 * in NESSUNO dei suoi riquadri. Restava sulla lavagna, invisibile al numero su
 * cui si decide. Trenta giorni è una scadenza che si sposta a mano in due
 * secondi; nessuna data è un buco che non si vede.
 */
const GIORNI_ALLA_CHIUSURA = 30;

/** Una probabilità pari a quella che l'interfaccia dà a mano.
 *
 *  Dal 07/09 è anche il valore di serie dello schema
 *  (`20260907010000_probabilita_predefinita.sql`), quindi passarlo qui è
 *  ridondante — e resta scritto apposta: un lead appena entrato non è una
 *  trattativa quasi chiusa, e questa riga lo dice a chi legge senza obbligarlo
 *  ad andare a cercare il default di una colonna. */
const PROBABILITA_INIZIALE = 50;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  if (req.method !== "POST") return json({ ok: false, error: "Usate POST." }, 405);

  const svc = serviceClient();

  // ─── Chi chiama ────────────────────────────────────────────────────────────
  const presentato = (req.headers.get("x-webhook-token") ?? "").trim();
  if (!presentato) {
    return json({ ok: false, error: "Manca l'intestazione x-webhook-token." }, 401);
  }

  const { data: riga } = await svc
    .from("integration_secret")
    .select("secret_enc")
    .eq("provider", "webhook")
    .maybeSingle();

  const chiave = Deno.env.get("INTEGRATION_ENC_KEY") ?? "";
  let atteso = "";
  if (riga?.secret_enc && chiave) {
    try {
      const s = JSON.parse(await decryptToken(riga.secret_enc, chiave)) as SegretiWebhook;
      atteso = s.token ?? "";
    } catch {
      atteso = "";
    }
  }

  // Una risposta sola per "webhook spento", "gettone sbagliato" e "chiave di
  // cifratura rotta": chi bussa non deve poter distinguere i tre casi. Il
  // motivo vero, quando serve, si legge nella scheda delle impostazioni.
  if (!atteso || !gettoniUguali(presentato, atteso)) {
    return json({ ok: false, error: "Gettone non valido." }, 401);
  }

  // ─── Cosa manda ────────────────────────────────────────────────────────────
  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ ok: false, error: "Il corpo non è JSON leggibile." }, 400);
  }
  // `JSON.parse` accetta anche `null`, un numero o una stringa: senza questa
  // riga il primo `corpo[k]` esplode in un 500 senza spiegazione.
  if (corpo === null || typeof corpo !== "object" || Array.isArray(corpo)) {
    return json({ ok: false, error: "Il corpo deve essere un oggetto JSON." }, 400);
  }

  const nomeIntero = primo(corpo, "nome", "name", "full_name", "nominativo");
  const email = primo(corpo, "email", "mail", "e_mail");
  const telefono = primo(corpo, "telefono", "phone", "tel", "cellulare");
  const azienda = primo(corpo, "azienda", "company", "organizzazione", "ragione_sociale");
  const note = primo(corpo, "note", "notes", "messaggio", "message");
  const origine = primo(corpo, "origine", "source", "provenienza") || "Webhook";
  const valore = importo(primo(corpo, "valore", "value", "importo"));

  // Un lead senza nessun modo di essere ricontattato non è un lead: è rumore
  // che riempie la pipeline e la rende inutile da guardare.
  if (!email && !telefono && !nomeIntero) {
    return json({ ok: false, error: "Serve almeno uno fra nome, email e telefono." }, 400);
  }

  // ─── A chi appartiene ──────────────────────────────────────────────────────
  // Nessun utente ha fatto questa richiesta, ma ogni riga dello schema vuole un
  // `created_by`. Si attribuisce a chi ha collegato il webhook: è la persona
  // che ha acceso questa porta, ed è rintracciabile.
  const { data: collegamento } = await svc
    .from("integration")
    .select("connected_by")
    .eq("provider", "webhook")
    .maybeSingle();
  const proprietario = collegamento?.connected_by as string | undefined;
  if (!proprietario) {
    return json({ ok: false, error: "Il webhook non ha un proprietario: ricollegatelo." }, 500);
  }

  // ─── Dove andrà a finire ───────────────────────────────────────────────────
  // Si legge PRIMA di scrivere qualunque cosa. Stava in fondo, e senza pipeline
  // il contatto nasceva, la trattativa no, e la risposta diceva comunque `ok`:
  // il lead spariva e chi lo aveva mandato era convinto fosse arrivato.
  const { data: stadio } = await svc
    .from("pipeline_stages")
    .select("id, pipeline_id")
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!stadio) {
    await segnaGuasto(svc, "Nessuna pipeline configurata: i lead in arrivo non hanno dove andare.");
    return json(
      { ok: false, error: "Nessuna pipeline configurata: create una pipeline prima di ricevere lead." },
      409,
    );
  }

  // ─── L'azienda ─────────────────────────────────────────────────────────────
  let aziendaId: string | null = null;
  if (azienda) {
    const { data: esistente } = await svc
      .from("companies")
      .select("id")
      .ilike("name", senzaJolly(azienda))
      .limit(1)
      .maybeSingle();
    if (esistente) {
      aziendaId = esistente.id as string;
    } else {
      const { data: nuova } = await svc
        .from("companies")
        .insert({ name: azienda, created_by: proprietario })
        .select("id")
        .single();
      aziendaId = (nuova?.id as string) ?? null;
    }
  }

  // ─── Il contatto ───────────────────────────────────────────────────────────
  // Prima si cerca. Make e n8n ritentano da soli quando una risposta tarda, e
  // senza questo passo ogni ritentativo creava una seconda scheda e una seconda
  // trattativa: la pipeline si riempiva di doppioni che sembravano lead veri.
  let contattoId: string | null = null;
  if (email || telefono) {
    const { data: gia } = await svc
      .from("contacts")
      .select("id")
      .or(
        [
          email ? `email.ilike.${senzaJolly(email)}` : null,
          telefono ? `phone.eq.${telefono}` : null,
        ].filter(Boolean).join(","),
      )
      .limit(1)
      .maybeSingle();
    contattoId = (gia?.id as string) ?? null;
  }

  if (!contattoId) {
    // Il nome non c'è quasi mai nei moduli delle inserzioni: senza questo
    // ripiego in rubrica nasceva una persona chiamata «maria@esempio.it».
    const perIlNome = nomeIntero || (email ? nomeDaEmail(email) : "") || azienda;
    const { nome, cognome } = spezzaNome(perIlNome);
    const { data: contatto, error: erroreContatto } = await svc
      .from("contacts")
      .insert({
        first_name: nome,
        last_name: cognome,
        email: email || null,
        phone: telefono || null,
        company_id: aziendaId,
        tags: [origine],
        created_by: proprietario,
      })
      .select("id")
      .single();
    if (erroreContatto || !contatto) {
      await segnaGuasto(svc, "Non è stato possibile creare il contatto di un lead in arrivo.");
      return json({ ok: false, error: "Non è stato possibile creare il contatto." }, 500);
    }
    contattoId = contatto.id as string;
  }

  // ─── La trattativa ─────────────────────────────────────────────────────────
  const chiusura = new Date();
  chiusura.setDate(chiusura.getDate() + GIORNI_ALLA_CHIUSURA);

  const titolo = azienda || nomeIntero || email || telefono;
  const { data: trattativa, error: erroreTrattativa } = await svc
    .from("deals")
    .insert({
      title: titolo,
      pipeline_id: stadio.pipeline_id,
      stage_id: stadio.id,
      company_id: aziendaId,
      contact_id: contattoId,
      owner_id: proprietario,
      created_by: proprietario,
      value: valore,
      probability: PROBABILITA_INIZIALE,
      close_date: chiusura.toISOString().slice(0, 10),
      notes: note || null,
    })
    .select("id")
    .single();

  // L'errore qui veniva ingoiato e la risposta restava `ok`. Il contatto esiste
  // già — lo si dice, invece di far credere che ci sia anche la trattativa.
  if (erroreTrattativa || !trattativa) {
    await segnaGuasto(svc, "Il contatto di un lead è entrato ma la trattativa non è nata.");
    return json(
      {
        ok: false,
        error: "Contatto creato, ma la trattativa non è nata: apritela a mano dalla sua scheda.",
        contatto: contattoId,
      },
      500,
    );
  }

  // ─── La traccia ────────────────────────────────────────────────────────────
  // Da dove è arrivato: senza questa riga, fra un mese nessuno sa più se quel
  // contatto è nato da un'inserzione, dal sito o da una telefonata.
  await svc.from("activities").insert({
    type: "note",
    title: `Lead da ${origine}`,
    description: note || null,
    deal_id: trattativa.id,
    contact_id: contattoId,
    user_id: proprietario,
  });

  await svc
    .from("integration")
    .update({ status: "connected", last_ok_at: new Date().toISOString(), last_error: null })
    .eq("provider", "webhook");

  return json({ ok: true, contatto: contattoId, trattativa: trattativa.id });
});

/**
 * Il guasto scritto dove il cliente lo vede.
 *
 * `lead-in` toccava la riga dell'integrazione solo quando andava bene, quindi
 * la scheda diceva «Attivo» mentre ogni lead veniva respinto. Un guasto che
 * non compare da nessuna parte è un guasto che dura finché qualcuno non nota
 * che i clienti hanno smesso di arrivare.
 */
async function segnaGuasto(svc: ReturnType<typeof serviceClient>, messaggio: string) {
  await svc
    .from("integration")
    .update({ status: "broken", last_error: messaggio })
    .eq("provider", "webhook");
}
