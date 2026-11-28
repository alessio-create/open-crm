// La porta unica per collegare uno strumento esterno.
//
// Tre azioni — collega, prova, scollega — e una regola sola: si valida PRIMA
// di salvare, e se il salvataggio locale fallisce non resta niente a metà.
//
// Perché una funzione sola e non una per fornitore: i connettori hanno lo
// stesso controllo di permessi, la stessa CORS e lo stesso passo di cifratura.
// Un file per connettore sarebbe tre copie delle stesse tre cose, che è
// esattamente il posto dove le copie divergono.
//
// I due fornitori hanno però un verso opposto, ed è l'unica cosa che qui si
// biforca: `resend` custodisce una chiave che ci danno LORO e che va chiesta a
// loro se vale; `webhook` genera una chiave NOSTRA, che non c'è nessuno a cui
// chiedere. Da cui `preparaSegreti`.

import { encryptToken, decryptToken } from "../_shared/gcrypto.ts";
import { getCaller, json, preflight, serviceClient } from "../_shared/http.ts";
import { valida as validaResend, type SegretiResend } from "./providers/resend.ts";
import {
  generaGettone,
  valida as validaWebhook,
  type SegretiWebhook,
} from "./providers/webhook.ts";

/** Solo questi, e mai un valore preso dal corpo della richiesta. */
const FORNITORI = ["resend", "webhook"] as const;
type Fornitore = (typeof FORNITORI)[number];

type Segreti = SegretiResend | SegretiWebhook;
type Esito =
  | { ok: true; account: string; meta: Record<string, unknown> }
  | { ok: false; error: string };

function chiaveCifratura(): string {
  const k = Deno.env.get("INTEGRATION_ENC_KEY");
  if (!k) throw new Error("INTEGRATION_ENC_KEY non configurata su questo progetto");
  return k;
}

/**
 * I segreti da custodire per questo fornitore.
 *
 * Per resend arrivano dal corpo della richiesta: è chi collega che li possiede.
 * Per il webhook li fabbrichiamo qui, e il corpo non c'entra — motivo per cui
 * ricollegare un webhook già collegato è il modo di REVOCARE il gettone
 * vecchio: ne nasce uno nuovo e il precedente smette di valere.
 */
function preparaSegreti(provider: Fornitore, corpo: Record<string, unknown>): Segreti {
  if (provider === "webhook") return { token: generaGettone() };
  return { api_key: String(corpo.api_key ?? ""), from: String(corpo.from ?? "") };
}

/** Chiede al fornitore se questi segreti valgono, prima che tocchino il database. */
async function validaSegreti(provider: Fornitore, s: Segreti): Promise<Esito> {
  if (provider === "webhook") return validaWebhook(s as SegretiWebhook);
  return await validaResend(s as SegretiResend);
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const svc = serviceClient();

  // Chi sei, e puoi farlo? Ricavato dal token, mai dal corpo.
  const caller = await getCaller(req, svc);
  if (!caller) return json({ ok: false, error: "Non siete autenticati." }, 401);
  if (!caller.isAdmin) {
    return json(
      { ok: false, error: "Solo un amministratore dello studio può collegare uno strumento." },
      403,
    );
  }

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ ok: false, error: "Richiesta non leggibile." }, 400);
  }

  const azione = String(corpo.action ?? "");
  const provider = String(corpo.provider ?? "") as Fornitore;
  if (!FORNITORI.includes(provider)) {
    return json({ ok: false, error: `Fornitore sconosciuto: ${provider}` }, 400);
  }

  // ─── Collega ───────────────────────────────────────────────────────────────
  if (azione === "connect") {
    const segreti = preparaSegreti(provider, corpo);

    const esito = await validaSegreti(provider, segreti);
    // Validazione fallita: non si scrive niente, da nessuna parte.
    if (!esito.ok) return json({ ok: false, error: esito.error }, 400);

    // C'era già un collegamento vivo? Serve per sapere cosa fare se qualcosa
    // va storto più avanti. Il rollback qui sotto cancellava la riga in ogni
    // caso: una rigenerazione fallita a metà distruggeva un webhook che stava
    // funzionando, e lasciava il cliente senza porta e senza modo di tornare
    // indietro. Su un collegamento che esisteva già si torna al vecchio, che è
    // ancora valido; solo su uno nuovo si pulisce.
    const { data: precedente } = await svc
      .from("integration_secret")
      .select("secret_enc")
      .eq("provider", provider)
      .maybeSingle();
    const cerano = !!precedente?.secret_enc;

    /** Toglie lo stato solo se non stiamo calpestando un collegamento vivo. */
    const annulla = async () => {
      if (!cerano) await svc.from("integration").delete().eq("provider", provider);
      else await segnaGuasto(svc, provider, "L'ultimo tentativo di ricollegare non è riuscito: il collegamento precedente è ancora attivo.");
    };

    const { error: erroreStato } = await svc.from("integration").upsert(
      {
        provider,
        status: "connected",
        account: esito.account,
        meta: esito.meta,
        last_ok_at: new Date().toISOString(),
        last_error: null,
        connected_by: caller.userId,
      },
      { onConflict: "provider" },
    );
    if (erroreStato) return json({ ok: false, error: "Salvataggio non riuscito." }, 500);


    let cifrato: string;
    try {
      cifrato = await encryptToken(JSON.stringify(segreti), chiaveCifratura());
    } catch {
      await annulla();
      return json(
        { ok: false, error: "Manca la chiave di cifratura su questo progetto: contattate chi ve l'ha installato." },
        500,
      );
    }

    const { error: erroreSegreto } = await svc
      .from("integration_secret")
      .upsert({ provider, secret_enc: cifrato }, { onConflict: "provider" });

    // Il segreto non è entrato: si toglie anche lo stato, altrimenti resta una
    // riga che dice "collegato" senza avere la chiave per esserlo davvero.
    if (erroreSegreto) {
      await annulla();
      return json({ ok: false, error: "Salvataggio non riuscito." }, 500);
    }

    // Il gettone del webhook torna UNA VOLTA SOLA, qui. Dopo è cifrato e non
    // lo rilegge nessuno — nemmeno l'amministratore, che è il punto di tenerlo
    // in quella tabella. Chi lo perde ne genera un altro.
    const gettone = provider === "webhook" ? (segreti as SegretiWebhook).token : undefined;

    return json({ ok: true, provider, account: esito.account, status: "connected", token: gettone });
  }

  // ─── Prova ─────────────────────────────────────────────────────────────────
  if (azione === "test") {
    const { data: segreto } = await svc
      .from("integration_secret")
      .select("secret_enc")
      .eq("provider", provider)
      .maybeSingle();
    if (!segreto?.secret_enc) {
      return json({ ok: false, error: "Questo strumento non è collegato." }, 404);
    }

    let segreti: Segreti;
    try {
      segreti = JSON.parse(await decryptToken(segreto.secret_enc, chiaveCifratura()));
    } catch {
      await segnaGuasto(svc, provider, "La chiave custodita non è leggibile: ricollegate lo strumento.");
      return json({ ok: false, error: "La chiave custodita non è leggibile: ricollegate lo strumento." }, 500);
    }

    const esito = await validaSegreti(provider, segreti);
    if (!esito.ok) {
      await segnaGuasto(svc, provider, esito.error);
      return json({ ok: false, error: esito.error }, 400);
    }

    await svc
      .from("integration")
      .update({
        status: "connected",
        account: esito.account,
        meta: esito.meta,
        last_ok_at: new Date().toISOString(),
        last_error: null,
      })
      .eq("provider", provider);

    return json({ ok: true, provider, account: esito.account, status: "connected" });
  }

  // ─── Scollega ──────────────────────────────────────────────────────────────
  if (azione === "disconnect") {
    // Il segreto se ne va per cascata dalla chiave esterna.
    const { error } = await svc.from("integration").delete().eq("provider", provider);
    if (error) return json({ ok: false, error: "Non è stato possibile scollegarlo." }, 500);
    return json({ ok: true, provider, status: "disconnected" });
  }

  return json({ ok: false, error: `Azione sconosciuta: ${azione}` }, 400);
});

/** Segna il guasto sulla riga di stato, senza mai scriverci dentro la chiave. */
async function segnaGuasto(
  svc: ReturnType<typeof serviceClient>,
  provider: string,
  messaggio: string,
) {
  await svc
    .from("integration")
    .update({ status: "broken", last_error: messaggio })
    .eq("provider", provider);
}
