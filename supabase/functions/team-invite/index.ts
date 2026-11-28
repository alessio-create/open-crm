// Gli inviti al team, veri.
//
// Prima gli inviti vivevano in uno stato React: comparivano in elenco,
// sparivano al ricaricamento della pagina, e il messaggio ammetteva per
// iscritto di essere un prototipo. Chi invitava restava convinto di aver fatto
// qualcosa.
//
// La consegna non passa da noi, di proposito: `inviteUserByEmail` manda
// l'email attraverso il servizio di posta del progetto. Quando il cliente
// collega Resend e incolla la stessa chiave nelle impostazioni SMTP di
// Supabase, gli inviti — e anche i messaggi di conferma e di reimposta
// password — partono dal suo dominio. Zero righe di template scritte da noi.

import { getCaller, json, preflight, serviceClient } from "../_shared/http.ts";

/** Mai preso dal corpo della richiesta senza passare da qui. */
const RUOLI = ["admin", "manager", "rep"] as const;
type Ruolo = (typeof RUOLI)[number];

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const svc = serviceClient();

  const caller = await getCaller(req, svc);
  if (!caller) return json({ ok: false, error: "Non siete autenticati." }, 401);
  if (!caller.isAdmin) {
    return json({ ok: false, error: "Solo un amministratore può invitare qualcuno." }, 403);
  }

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ ok: false, error: "Richiesta non leggibile." }, 400);
  }

  const azione = String(corpo.action ?? "");

  // ─── Chi è stato invitato e non è ancora entrato ───────────────────────────
  if (azione === "list") {
    const { data, error } = await svc.auth.admin.listUsers({ perPage: 200 });
    if (error) return json({ ok: false, error: "Non riusciamo a leggere gli inviti." }, 500);

    // Il tranello: il profilo nasce al momento dell'INVITO (il trigger su
    // auth.users), quindi un invitato compare già fra i membri prima di aver
    // accettato. È `last_sign_in_at` a distinguere chi è entrato davvero da
    // chi ha solo ricevuto l'email.
    const inSospeso = (data.users ?? [])
      .filter((u) => u.invited_at && !u.last_sign_in_at)
      .map((u) => ({ email: u.email, invitato_il: u.invited_at }));

    return json({ ok: true, inSospeso });
  }

  // ─── Invita ────────────────────────────────────────────────────────────────
  if (azione === "invite") {
    const email = String(corpo.email ?? "").trim().toLowerCase();
    const ruolo = String(corpo.role ?? "rep") as Ruolo;
    const nome = String(corpo.full_name ?? "").trim();

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return json({ ok: false, error: "Questo indirizzo email non è valido." }, 400);
    }
    if (!RUOLI.includes(ruolo)) {
      return json({ ok: false, error: `Ruolo sconosciuto: ${ruolo}` }, 400);
    }

    const dove = Deno.env.get("APP_URL") ?? "";
    const { data, error } = await svc.auth.admin.inviteUserByEmail(email, {
      redirectTo: dove || undefined,
      data: nome ? { full_name: nome } : undefined,
    });

    // Già registrato: non si tocca il suo accesso, gli si dà solo il ruolo.
    let userId = data?.user?.id ?? null;
    let esisteva = false;
    if (error) {
      const messaggio = error.message.toLowerCase();
      if (messaggio.includes("already") || messaggio.includes("registered") || messaggio.includes("exists")) {
        const { data: tutti } = await svc.auth.admin.listUsers({ perPage: 200 });
        userId = tutti?.users?.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
        esisteva = true;
        if (!userId) {
          return json({ ok: false, error: "Questa persona risulta già registrata ma non la troviamo." }, 500);
        }
      } else if (messaggio.includes("rate") || messaggio.includes("limit")) {
        // Il caso vero del primo giorno: dieci inviti la stessa mattina col
        // servizio di posta incluso in Supabase, che ne manda pochi all'ora.
        return json(
          {
            ok: false,
            error:
              "Il servizio di posta ha rifiutato l'invio per troppi invii ravvicinati. " +
              "Collegate un mittente vostro nelle impostazioni SMTP del progetto, oppure riprovate fra un'ora.",
          },
          429,
        );
      } else {
        return json({ ok: false, error: "Invito non riuscito. Riprovate fra poco." }, 500);
      }
    }

    // Il ruolo esiste prima del primo accesso: chi entra trova già i suoi
    // permessi, invece di un prodotto a metà da sistemare a mano dopo.
    if (userId) {
      const { error: erroreRuolo } = await svc
        .from("user_roles")
        .upsert({ user_id: userId, role: ruolo }, { onConflict: "user_id,role" });
      if (erroreRuolo) {
        return json(
          { ok: false, error: "Invito mandato, ma il ruolo non è stato assegnato: assegnatelo a mano." },
          500,
        );
      }
    }

    // Nella risposta non entra nessun token, mai.
    return json({ ok: true, email, esisteva });
  }

  return json({ ok: false, error: `Azione sconosciuta: ${azione}` }, 400);
});
