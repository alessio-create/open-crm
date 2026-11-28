import { describe, expect, it } from "vitest";
import {
  generaGettone,
  gettoniUguali,
  importo,
  nomeDaEmail,
  primo,
  senzaJolly,
  spezzaNome,
  valida,
} from "../../supabase/functions/integrations/providers/webhook";

/**
 * Le prove del webhook in entrata.
 *
 * Il resto della funzione `lead-in` parla col database e non si prova qui.
 * Quello che si prova è ciò che sbaglia in silenzio: un gettone accettato
 * quando non dovrebbe, e un corpo letto male da uno strumento che chiama i
 * campi in inglese. Nessuno dei due fa rumore quando va storto — il primo
 * apre una porta, il secondo riempie la pipeline di contatti senza nome.
 */

describe("il gettone", () => {
  it("nasce con la forma dichiarata, e ogni volta diverso", () => {
    const a = generaGettone();
    const b = generaGettone();
    expect(a).toMatch(/^whk_[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
    expect(valida({ token: a })).toMatchObject({ ok: true });
  });

  it("rifiuta ciò che non ha la forma giusta", () => {
    for (const storto of ["", "whk_", "whk_abc", "abc", generaGettone() + "0", generaGettone().slice(0, -1)]) {
      expect(valida({ token: storto }).ok, `avrebbe dovuto rifiutare «${storto}»`).toBe(false);
    }
  });

  it("il confronto vale solo sull'uguaglianza esatta", () => {
    const g = generaGettone();
    // L'ultimo carattere va cambiato in uno DIVERSO, non in uno fisso: un
    // gettone esadecimale finisce per "0" una volta su sedici, e con "0" fisso
    // questo caso passava quindici volte e falliva la sedicesima. Un test che
    // fallisce a caso è peggio di un test che manca: lo si impara a ignorare.
    const diverso = g.slice(0, -1) + (g.endsWith("0") ? "1" : "0");
    expect(gettoniUguali(g, g)).toBe(true);
    expect(gettoniUguali(g, diverso)).toBe(false);
    // Un prefisso giusto non basta: è il caso che un `startsWith` distratto
    // farebbe passare, ed è esattamente come si entra da una porta così.
    expect(gettoniUguali(g, g.slice(0, 40))).toBe(false);
    expect(gettoniUguali("", "")).toBe(true);
  });
});

describe("leggere il corpo di chi ci chiama", () => {
  it("prende il primo campo utile, in italiano o in inglese", () => {
    expect(primo({ nome: "Maria" }, "nome", "name")).toBe("Maria");
    expect(primo({ name: "Maria" }, "nome", "name")).toBe("Maria");
    // I moduli pronti mandano spesso la chiave vuota invece di ometterla: se
    // ci si fermasse alla prima PRESENTE, il campo buono dietro andrebbe perso.
    expect(primo({ nome: "", name: "Maria" }, "nome", "name")).toBe("Maria");
    expect(primo({ nome: "  Maria  " }, "nome")).toBe("Maria");
    expect(primo({ telefono: 3331234567 }, "telefono")).toBe("3331234567");
    expect(primo({ nome: null }, "nome", "name")).toBe("");
    expect(primo({}, "nome")).toBe("");
  });

  it("spezza il nome lasciando il cognome intero", () => {
    expect(spezzaNome("Maria Rossi")).toEqual({ nome: "Maria", cognome: "Rossi" });
    expect(spezzaNome("Maria")).toEqual({ nome: "Maria", cognome: "" });
    expect(spezzaNome("Maria Anna De Rossi")).toEqual({ nome: "Maria Anna De", cognome: "Rossi" });
    expect(spezzaNome("  Maria   Rossi  ")).toEqual({ nome: "Maria", cognome: "Rossi" });
  });

  it("un corpo vuoto non produce un contatto senza nome", () => {
    // Lo schema vuole `first_name` non nullo: se questa tornasse vuota,
    // l'inserimento fallirebbe con un errore del database invece che con il
    // messaggio che `lead-in` sa dare.
    expect(spezzaNome("").nome).toBeTruthy();
  });
});

describe("l'importo, come lo scrive chi ci chiama", () => {
  it("legge i formati veri senza cambiare l'ordine di grandezza", () => {
    // Il difetto che questi casi impediscono: `Number("1.500")` fa 1.5, e un
    // lead da millecinquecento euro entra in pipeline come uno da un euro e
    // mezzo. Non fa rumore: la trattativa c'e', solo il numero e' sbagliato.
    expect(importo("1.500")).toBe(1500);
    expect(importo("1.500,00")).toBe(1500);
    expect(importo("1,500.00")).toBe(1500);
    expect(importo("1 500")).toBe(1500);
    expect(importo("€ 1.500,50")).toBe(1500.5);
    expect(importo("1500")).toBe(1500);
    expect(importo("1500,5")).toBe(1500.5);
    expect(importo("0")).toBe(0);
  });

  it("su ciò che non è un numero torna zero invece di NaN", () => {
    // `NaN` in una colonna numerica fa fallire l'inserimento con un errore del
    // database, non con il messaggio che lead-in sa dare.
    for (const s of ["", "   ", "gratis", "€", "abc"]) {
      expect(importo(s), `«${s}»`).toBe(0);
    }
  });
});

describe("i jolly di LIKE", () => {
  // String.raw perché qui ogni barra conta: scritte come stringhe normali,
  // metà di questi casi asserirebbero silenziosamente un'altra cosa.
  it("rende letterali i caratteri che aggancerebbero l'azienda sbagliata", () => {
    // Il rilievo trovato da quattro revisori su sei: in `ilike` un "%" non è
    // un carattere, è «una cosa qualsiasi», e il lead si aggancia alla prima
    // azienda che capita fra quelle del cliente.
    expect(senzaJolly("%")).toBe(String.raw`\%`);
    expect(senzaJolly("A_B")).toBe(String.raw`A\_B`);
    expect(senzaJolly(String.raw`50%\_sconto`)).toBe(String.raw`50\%\\\_sconto`);
  });

  it("lascia intatto un nome di azienda normale", () => {
    // Se scappasse anche i punti, «Rossi S.r.l.» non si troverebbe più e ogni
    // lead di quel cliente creerebbe un doppione dell'azienda.
    for (const n of ["Rossi S.r.l.", "Studio Legale Bianchi & Associati", "ACME-2"]) {
      expect(senzaJolly(n), n).toBe(n);
    }
  });
});

describe("il nome quando chi manda il lead non lo dà", () => {
  it("dall'indirizzo tira fuori qualcosa di leggibile", () => {
    // Senza, in rubrica nasce una persona il cui nome di battesimo e'
    // «maria.rossi@esempio.it».
    expect(nomeDaEmail("maria.rossi@esempio.it")).toBe("Maria Rossi");
    expect(nomeDaEmail("m.bianchi@studio.it")).toBe("M Bianchi");
    expect(nomeDaEmail("info@esempio.it")).toBe("Info");
  });

  it("su un indirizzo inutilizzabile non inventa niente", () => {
    // Torna vuoto, e chi chiama ricade sul passo dopo invece di scrivere
    // spazzatura nel campo nome.
    expect(nomeDaEmail("@esempio.it")).toBe("");
    expect(nomeDaEmail("")).toBe("");
  });
});
