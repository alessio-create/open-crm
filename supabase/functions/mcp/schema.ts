// Da forma zod a JSON Schema.
//
// PERCHE' ESISTE. I nove strumenti dichiarano i loro argomenti in zod, che e'
// comodo da leggere e valida a runtime. Il protocollo MCP invece pubblica gli
// argomenti in JSON Schema: e' quello che un client legge per sapere come
// chiamare uno strumento. Finora la conversione la faceva il pacchetto di
// terzi che stiamo togliendo.
//
// Non e' un convertitore generico e non deve diventarlo: copre esattamente i
// costrutti che i nostri strumenti usano — stringa, numero, booleano, enum,
// con optional / uuid / min / max / int / default / describe. Se un giorno
// serve altro, `sconosciuto` fallisce a voce alta invece di pubblicare uno
// schema muto, che sarebbe il difetto peggiore: un client vedrebbe lo
// strumento e non saprebbe come chiamarlo.

export interface JsonSchema {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required: string[];
  additionalProperties: false;
}

/** Quel poco che ci serve leggere dei `_def` di zod. */
interface DefZod {
  typeName?: string;
  description?: string;
  checks?: { kind: string; value?: unknown }[];
  values?: string[];
  innerType?: { _def?: DefZod };
  defaultValue?: () => unknown;
}

const def = (campo: unknown): DefZod => ((campo as { _def?: DefZod })?._def ?? {});

function campoToSchema(campo: unknown, nome: string): { schema: Record<string, unknown>; obbligatorio: boolean } {
  const d = def(campo);
  const descrizione = d.description;

  // `.optional()` e `.default()` avvolgono il tipo vero: si scarta il
  // guscio e si tiene la descrizione, che sta sul guscio esterno.
  if (d.typeName === "ZodOptional" || d.typeName === "ZodDefault") {
    const dentro = campoToSchema(d.innerType, nome);
    if (descrizione) dentro.schema.description = descrizione;
    if (d.typeName === "ZodDefault" && typeof d.defaultValue === "function") {
      dentro.schema.default = d.defaultValue();
    }
    // Un campo con un valore predefinito NON e' obbligatorio: il senso del
    // predefinito e' proprio poterlo omettere.
    return { schema: dentro.schema, obbligatorio: false };
  }

  const schema: Record<string, unknown> = {};
  if (descrizione) schema.description = descrizione;
  const checks = d.checks ?? [];

  switch (d.typeName) {
    case "ZodString": {
      schema.type = "string";
      for (const c of checks) {
        if (c.kind === "uuid") schema.format = "uuid";
        if (c.kind === "email") schema.format = "email";
        if (c.kind === "min") schema.minLength = c.value;
        if (c.kind === "max") schema.maxLength = c.value;
        // `.trim()` è una trasformazione, non un vincolo: non ha
        // rappresentazione in JSON Schema e si ignora di proposito.
      }
      break;
    }
    case "ZodNumber": {
      schema.type = checks.some((c) => c.kind === "int") ? "integer" : "number";
      for (const c of checks) {
        if (c.kind === "min") schema.minimum = c.value;
        if (c.kind === "max") schema.maximum = c.value;
      }
      break;
    }
    case "ZodBoolean":
      schema.type = "boolean";
      break;
    case "ZodEnum":
      schema.type = "string";
      schema.enum = d.values ?? [];
      break;
    default:
      throw new Error(
        `schema.ts non sa convertire «${d.typeName ?? "?"}» (campo «${nome}»). ` +
          "Aggiungete il caso qui invece di pubblicare uno strumento che il client non sa chiamare.",
      );
  }

  return { schema, obbligatorio: true };
}

/** La forma zod di uno strumento diventa lo schema che il client legge. */
export function formaToJsonSchema(forma: Record<string, unknown>): JsonSchema {
  const properties: Record<string, Record<string, unknown>> = {};
  const required: string[] = [];

  for (const [nome, campo] of Object.entries(forma)) {
    const { schema, obbligatorio } = campoToSchema(campo, nome);
    properties[nome] = schema;
    if (obbligatorio) required.push(nome);
  }

  return { type: "object", properties, required, additionalProperties: false };
}
