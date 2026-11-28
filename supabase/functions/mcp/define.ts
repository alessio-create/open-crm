// I tipi degli strumenti, in casa nostra.
//
// Perché esiste questo file: gli otto strumenti importavano `defineTool` e
// `ToolContext` da un pacchetto di terzi. Non era un problema di peso — è che
// una funzione Deno risolve gli specificatori `npm:` a ogni partenza a freddo:
// se quel pacchetto viene ritirato, i deploy si rompono su un prodotto che
// abbiamo consegnato a un cliente. E un prodotto su misura non dovrebbe avere
// il nome di un fornitore dentro nove file su dieci.
//
// `defineTool` è una funzione di identità: serve solo a far controllare la
// forma dell'oggetto al compilatore. Riscriverla qui costa due righe e
// scollega nove file su dieci; resta solo `index.ts`, che ha bisogno del
// trasporto vero e si migra a parte, quando c'è tempo di provarlo contro un
// client MCP.

/** Il contesto di una chiamata: chi sta parlando e con quale token. */
export interface ToolContext {
  /** Il token OAuth verificato di chi chiama. Null se non autenticato. */
  getToken(): string | null;
  isAuthenticated(): boolean;
}

/** Cosa uno strumento restituisce all'agente. */
export interface ToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  /** Forma zod degli argomenti, campo per campo. */
  inputSchema: Record<string, unknown>;
  /**
   * I promemoria per il client MCP:
   * - `readOnlyHint`: non cambia niente
   * - `destructiveHint`: non si torna indietro (un'email spedita, per dire)
   * - `openWorldHint`: esce dal prodotto e tocca il mondo là fuori
   */
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
  handler: (input: never, ctx: ToolContext) => Promise<ToolResult>;
}

/** Identità con i tipi: quello che entra è quello che esce, controllato. */
export function defineTool<T extends ToolDefinition>(strumento: T): T {
  return strumento;
}
