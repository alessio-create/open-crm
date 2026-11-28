// Mandare un'email a un contatto.
//
// LA REGOLA, e vale la pena capirla prima di leggere il codice: questa
// funzione non accetta MAI un indirizzo scritto a mano. Accetta l'id di un
// contatto, e l'indirizzo lo tira fuori lei dalla rubrica, leggendola con i
// permessi di chi chiama.
//
// Non è una scomodità: è la sola difesa che regge quando a spedire è un
// agente. Un agente lavora col token dell'utente, quindi qualunque regola
// messa dentro lo strumento MCP sarebbe aggirabile chiamando direttamente
// questa funzione. Messa qui, non lo è: un agente manipolato da un'istruzione
// nascosta dentro un'email letta può al massimo scrivere a qualcuno che è già
// in rubrica.
//
// Costa anche meno codice del contrario — niente analisi di indirizzi, niente
// liste di destinatari da validare — e in cambio l'attività resta agganciata
// al contatto giusto senza doverla collegare a mano.

import { createClient } from "npm:@supabase/supabase-js@^2.103.2";
import { decryptToken } from "../_shared/gcrypto.ts";
import { getCaller, json, preflight, serviceClient } from "../_shared/http.ts";
import { estraiEmail } from "../integrations/providers/resend.ts";

interface SegretiResend {
  api_key: string;
  from: string;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const svc = serviceClient();
  const caller = await getCaller(req, svc);
  if (!caller) return json({ ok: false, error: "Non siete autenticati." }, 401);
  // Spedire è lavoro normale: non serve essere amministratori. Collegare la
  // posta sì, ma quello è un altro gesto, e passa da un'altra funzione.

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ ok: false, error: "Richiesta non leggibile." }, 400);
  }

  const contattoId = String(corpo.contactId ?? "");
  const oggetto = String(corpo.subject ?? "").trim();
  const testo = String(corpo.body ?? "").trim();
  const trattativaId = corpo.dealId ? String(corpo.dealId) : null;

  if (!contattoId) return json({ ok: false, error: "Serve il contatto a cui scrivere." }, 400);
  if (oggetto.length < 2) return json({ ok: false, error: "L'oggetto è troppo corto." }, 400);
  if (!testo) return json({ ok: false, error: "Il messaggio è vuoto." }, 400);
  if (testo.length > 50_000) return json({ ok: false, error: "Il messaggio è troppo lungo." }, 400);

  // Il contatto si legge con il token di CHI CHIAMA: se quella persona non
  // potrebbe vederlo, non può nemmeno scrivergli.
  const comeUtente = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    {
      global: { headers: { Authorization: req.headers.get("authorization") ?? "" } },
      auth: { persistSession: false },
    },
  );

  const { data: contatto, error: erroreContatto } = await comeUtente
    .from("contacts")
    .select("id, first_name, last_name, email")
    .eq("id", contattoId)
    .maybeSingle();

  if (erroreContatto) return json({ ok: false, error: "Non riusciamo a leggere il contatto." }, 500);
  if (!contatto) return json({ ok: false, error: "Contatto non trovato." }, 404);
  if (!contatto.email) {
    return json(
      { ok: false, error: `${contatto.first_name} ${contatto.last_name} non ha un'email in rubrica.` },
      400,
    );
  }

  // ─── La chiave: la legge solo il ruolo di servizio ─────────────────────────
  const { data: riga } = await svc
    .from("integration_secret")
    .select("secret_enc")
    .eq("provider", "resend")
    .maybeSingle();

  if (!riga?.secret_enc) {
    return json(
      { ok: false, error: "La posta non è collegata. Si collega da Impostazioni → Integrazioni." },
      409,
    );
  }

  let segreti: SegretiResend;
  try {
    segreti = JSON.parse(await decryptToken(riga.secret_enc, Deno.env.get("INTEGRATION_ENC_KEY") ?? ""));
  } catch {
    return json({ ok: false, error: "La chiave custodita non è leggibile: ricollegate la posta." }, 500);
  }

  // ─── L'invio ───────────────────────────────────────────────────────────────
  let risposta: Response;
  try {
    risposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${segreti.api_key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: segreti.from,
        to: [estraiEmail(contatto.email)],
        subject: oggetto,
        text: testo,
      }),
    });
  } catch {
    return json({ ok: false, error: "Non riusciamo a raggiungere il servizio di posta." }, 502);
  }

  if (!risposta.ok) {
    // Il messaggio di Resend può contenere dettagli tecnici, ma non la chiave:
    // sta nell'intestazione, non nel corpo. Si passa com'è, aiuta a capire.
    let dettaglio = "";
    try {
      dettaglio = ((await risposta.json()) as { message?: string })?.message ?? "";
    } catch {
      dettaglio = "";
    }
    await svc
      .from("integration")
      .update({ status: "broken", last_error: dettaglio || `Resend ha risposto ${risposta.status}.` })
      .eq("provider", "resend");
    return json({ ok: false, error: dettaglio || "Il servizio di posta ha rifiutato l'invio." }, 502);
  }

  // ─── L'attività, scritta come l'utente ─────────────────────────────────────
  // Se questa fallisce l'email è comunque partita: si dice, invece di far
  // credere che non sia successo niente.
  const { error: erroreAttivita } = await comeUtente.from("activities").insert({
    type: "email",
    title: oggetto,
    description: testo,
    contact_id: contatto.id,
    deal_id: trattativaId,
    user_id: caller.userId,
  });

  await svc
    .from("integration")
    .update({ status: "connected", last_ok_at: new Date().toISOString(), last_error: null })
    .eq("provider", "resend");

  return json({
    ok: true,
    inviataA: estraiEmail(contatto.email),
    attivitaRegistrata: !erroreAttivita,
  });
});
