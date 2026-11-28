import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formaToJsonSchema } from "../../supabase/functions/mcp/schema";

/**
 * Il convertitore da zod a JSON Schema.
 *
 * Conta perché è quello che un client MCP legge per sapere come chiamare uno
 * strumento: se sbaglia, lo strumento compare nell'elenco e non si riesce a
 * usare. E si rompe in silenzio — nessun errore da nessuna parte, solo un
 * agente che non riesce a fare una cosa che l'elenco dice di saper fare.
 */
describe("formaToJsonSchema", () => {
  it("una stringa obbligatoria finisce fra i required", () => {
    const s = formaToJsonSchema({ titolo: z.string() });
    expect(s.properties.titolo).toEqual({ type: "string" });
    expect(s.required).toEqual(["titolo"]);
  });

  it("optional toglie dai required e conserva la descrizione", () => {
    const s = formaToJsonSchema({
      stadio: z.string().optional().describe("Nome dello stadio"),
    });
    expect(s.properties.stadio).toEqual({ type: "string", description: "Nome dello stadio" });
    expect(s.required).toEqual([]);
  });

  it("uuid diventa un formato, non un vincolo perso", () => {
    const s = formaToJsonSchema({ id: z.string().uuid() });
    expect(s.properties.id).toMatchObject({ type: "string", format: "uuid" });
  });

  it("min e max su stringa diventano lunghezze", () => {
    const s = formaToJsonSchema({ oggetto: z.string().trim().min(2).max(200) });
    expect(s.properties.oggetto).toMatchObject({ type: "string", minLength: 2, maxLength: 200 });
  });

  it("un intero con limiti e predefinito non è obbligatorio", () => {
    const s = formaToJsonSchema({ limite: z.number().int().min(1).max(100).default(50) });
    expect(s.properties.limite).toMatchObject({ type: "integer", minimum: 1, maximum: 100, default: 50 });
    expect(s.required).toEqual([]);
  });

  it("un enum pubblica i valori ammessi", () => {
    const s = formaToJsonSchema({ tipo: z.enum(["call", "email", "meeting", "note"]) });
    expect(s.properties.tipo).toMatchObject({ type: "string", enum: ["call", "email", "meeting", "note"] });
    expect(s.required).toEqual(["tipo"]);
  });

  it("il booleano passa", () => {
    const s = formaToJsonSchema({ soloAperte: z.boolean().optional() });
    expect(s.properties.soloAperte).toEqual({ type: "boolean" });
  });

  it("non pubblica argomenti non dichiarati", () => {
    const s = formaToJsonSchema({ a: z.string() });
    expect(s.additionalProperties).toBe(false);
  });

  // La regola che tiene onesto il convertitore: davanti a un costrutto che non
  // conosce deve gridare, non pubblicare uno schema muto che il client non sa
  // usare.
  it("un costrutto sconosciuto fallisce a voce alta", () => {
    expect(() => formaToJsonSchema({ q: z.array(z.string()) })).toThrow(/non sa convertire/);
  });
});
