// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { estraiEmail, valida, type EsitoValidazione } from "../../supabase/functions/integrations/providers/resend";

/**
 * Il punto che conta: una chiave sbagliata non deve MAI arrivare al
 * salvataggio. Se questa validazione lascia passare qualcosa, l'interfaccia
 * dirà "collegato" e il guasto salterà fuori settimane dopo, quando la prima
 * email non parte e nessuno collega più le due cose.
 */


/**
 * Perché questi due aiutanti invece del normale restringimento di tipo:
 * il progetto ha `strictNullChecks: false` (tsconfig.json), e senza quello
 * TypeScript non restringe un'unione sul suo discriminante — `if (!e.ok)` non
 * basta a fargli vedere `e.error`. Il giorno in cui il progetto passa a
 * `strict: true`, questi due si cancellano e si torna al restringimento.
 */
function erroreDi(e: EsitoValidazione): string {
  return (e as { error?: string }).error ?? "";
}
function esitoOk(e: EsitoValidazione) {
  return e as { ok: true; account: string; meta: Record<string, unknown> };
}

const CHIAVE_BUONA = { api_key: "re_abc123", from: "Studio <info@studio.it>" };

/** Un finto Resend che risponde come deciso, e conta quante volte è chiamato. */
function fintoFetch(stato: number, corpo: unknown = { data: [] }) {
  return vi.fn(async () =>
    new Response(JSON.stringify(corpo), {
      status: stato,
      headers: { "content-type": "application/json" },
    }),
  );
}

describe("valida — cosa non deve passare", () => {
  it("una chiave che non è di Resend viene fermata senza nemmeno chiamare il fornitore", async () => {
    const f = fintoFetch(200);
    const esito = await valida({ api_key: "sk_live_qualcosa", from: "a@b.it" }, f as never);
    expect(esito.ok).toBe(false);
    // Il dettaglio che conta: nessuna chiamata di rete per una cosa decidibile qui.
    expect(f).not.toHaveBeenCalled();
  });

  it("un mittente non valido viene fermato prima della rete", async () => {
    const f = fintoFetch(200);
    const esito = await valida({ api_key: "re_abc", from: "non-una-email" }, f as never);
    expect(esito.ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("chiave rifiutata da Resend: si dice cosa fare, non «errore 401»", async () => {
    const esito = await valida(CHIAVE_BUONA, fintoFetch(401) as never);
    expect(esito.ok).toBe(false);
    expect(erroreDi(esito)).toMatch(/copiata per intero/i);
  });

  it("una chiave inesistente (400) non invita a «riprovare»: non c'è niente da riprovare", async () => {
    // Resend risponde 400, non 401, per una chiave dal formato giusto ma finta.
    // Trattarla come un guasto passeggero manderebbe una persona a premere lo
    // stesso bottone per sempre.
    const esito = await valida(CHIAVE_BUONA, fintoFetch(400) as never);
    expect(esito.ok).toBe(false);
    expect(erroreDi(esito)).toMatch(/copiata per intero/i);
    expect(erroreDi(esito)).not.toMatch(/riprovate fra poco/i);
  });

  it("se invece è Resend a essere giù (500), allora sì che si riprova", async () => {
    const esito = await valida(CHIAVE_BUONA, fintoFetch(500) as never);
    expect(esito.ok).toBe(false);
    expect(erroreDi(esito)).toMatch(/Riprovate fra poco/i);
  });

  it("Resend irraggiungibile: non si scambia un guasto di rete per una chiave sbagliata", async () => {
    const f = vi.fn(async () => {
      throw new Error("rete assente");
    });
    const esito = await valida(CHIAVE_BUONA, f as never);
    expect(esito.ok).toBe(false);
    expect(erroreDi(esito)).toMatch(/Riprovate/i);
  });
});

describe("valida — cosa passa, e cosa racconta", () => {
  it("con il dominio del mittente verificato, l'account è quel dominio", async () => {
    const f = fintoFetch(200, { data: [{ name: "studio.it", status: "verified" }] });
    const esito = await valida(CHIAVE_BUONA, f as never);
    expect(esito.ok).toBe(true);
    expect(esitoOk(esito).account).toBe("studio.it");
    expect(esitoOk(esito).meta.dominio_verificato).toBe(true);
  });

  it("dominio non ancora verificato: si collega lo stesso, ma lo dice", async () => {
    // Il caso del primo giorno: la chiave è buona, il DNS non è ancora fatto.
    // Rifiutare qui bloccherebbe una installazione perfettamente funzionante.
    const f = fintoFetch(200, { data: [{ name: "altro.it", status: "verified" }] });
    const esito = await valida(CHIAVE_BUONA, f as never);
    expect(esito.ok).toBe(true);
    expect(esitoOk(esito).account).toBe("resend.dev");
    expect(esitoOk(esito).meta.dominio_verificato).toBe(false);
  });

  it("una risposta illeggibile non invalida una chiave che il fornitore ha accettato", async () => {
    const f = vi.fn(async () => new Response("non json", { status: 200 }));
    const esito = await valida(CHIAVE_BUONA, f as never);
    expect(esito.ok).toBe(true);
  });
});

describe("estraiEmail", () => {
  it("tira fuori l'indirizzo da un mittente con il nome davanti", () => {
    expect(estraiEmail("Studio Rossi <info@rossi.it>")).toBe("info@rossi.it");
  });
  it("lascia stare un indirizzo già nudo", () => {
    expect(estraiEmail(" info@rossi.it ")).toBe("info@rossi.it");
  });
});
