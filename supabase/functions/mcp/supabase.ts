import { createClient } from "npm:@supabase/supabase-js@^2.103.2";
import type { ToolContext } from "./define.ts";

type RuntimeGlobals = typeof globalThis & {
  Deno?: { env?: { get?: (name: string) => string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};

export function runtimeEnv(name: string): string | undefined {
  const runtime = globalThis as RuntimeGlobals;
  return runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name];
}

function configuredEnv(names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = runtimeEnv(name)?.trim();
    if (value) return value;
  }
  return undefined;
}

export function supabaseProjectUrl(): string {
  const url = configuredEnv(["SUPABASE_URL", "VITE_SUPABASE_URL"]);
  if (!url) throw new Error("SUPABASE_URL (o VITE_SUPABASE_URL) è obbligatoria");
  return url;
}

export function supabasePublishableKey(): string {
  const direct = configuredEnv(["SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY"]);
  if (direct) return direct;
  const keyset = runtimeEnv("SUPABASE_PUBLISHABLE_KEYS");
  if (keyset) {
    try {
      const parsed: unknown = JSON.parse(keyset);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const keys = parsed as Record<string, unknown>;
        const key = [keys.default, ...Object.values(keys)]
          .find((v): v is string => typeof v === "string" && v.trim().startsWith("sb_publishable_"))
          ?.trim();
        if (key) return key;
      }
    } catch {
      /* si prosegue coi nomi storici */
    }
  }
  const legacy = configuredEnv(["SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"]);
  if (legacy) return legacy;
  throw new Error("Serve SUPABASE_PUBLISHABLE_KEY (o SUPABASE_ANON_KEY)");
}

/**
 * Il cuore della sicurezza: si inoltra il token di CHI sta chiamando, quindi la
 * RLS gira come quell'utente. L'agente non può leggere né scrivere niente che
 * la persona collegata non potrebbe già fare a mano.
 */
export function supabaseForUser(ctx: ToolContext) {
  const token = ctx.getToken();
  if (!token) throw new Error("supabaseForUser richiede un token OAuth verificato");
  return createClient(supabaseProjectUrl(), supabasePublishableKey(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** La pipeline su cui lavorare: quella indicata, altrimenti la prima accessibile. */
export async function risolviPipeline(
  supabase: ReturnType<typeof supabaseForUser>,
  pipelineId?: string,
): Promise<{ id: string; name: string }> {
  const q = supabase.from("pipelines").select("id,name").order("created_at", { ascending: true });
  const { data, error } = pipelineId ? await q.eq("id", pipelineId).maybeSingle() : await q.limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Nessuna pipeline accessibile per questo utente");
  return data as { id: string; name: string };
}

/** Chi sta chiamando: serve per owner_id e created_by quando si scrive. */
export async function utenteCorrente(
  supabase: ReturnType<typeof supabaseForUser>,
): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Utente non identificabile dal token");
  return data.user.id;
}

/** Risposta di errore uniforme: un guasto non deve far esplodere l'agente. */
export function errore(messaggio: string) {
  return { content: [{ type: "text" as const, text: messaggio }], isError: true };
}

/**
 * Il collegamento e' acceso per questa persona?
 *
 * Non e' un controllo di sicurezza in piu' — la RLS gia' limita l'agente ai
 * permessi di chi lo usa — ma e' la risposta alla prima domanda che fa un
 * cliente: «se domani cambio idea, come lo spengo?». Spento in partenza,
 * acceso da chi lo vuole, revocabile in un click.
 *
 * La funzione aggiorna anche l'ultimo uso, cosi' si distingue un collegamento
 * vivo da uno dimenticato. Gira col token di chi chiama: la RLS impedisce da
 * sola di toccare la riga di un altro.
 */
export async function agenteAbilitato(
  supabase: ReturnType<typeof supabaseForUser>,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("agente_visto");
  // Se la lettura fallisce si nega: davanti a un dubbio, un agente non lavora.
  if (error) return false;
  return data === true;
}

/** Il messaggio unico di quando il collegamento non e' acceso. */
export function nonAbilitato() {
  return errore(
    "Il collegamento dell'agente non è attivo per questo account. " +
      "Si accende da Impostazioni → Integrazioni, nella scheda dell'AI.",
  );
}
