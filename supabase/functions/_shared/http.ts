// Le quattro cose che ogni funzione di servizio rifà, scritte una volta.
//
// Viene dal `sync.ts` della piattaforma multi-studio, con ogni concetto di
// tenant tolto: qui c'è un solo studio per installazione, quindi non esiste
// "a quale studio appartiene chi chiama" — esiste solo "chi è, e può farlo".

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@^2.103.2";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

/** La richiesta di prova che i browser mandano prima di quella vera. */
export function preflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: CORS }) : null;
}

export function json(corpo: unknown, stato = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

/**
 * Il client che scavalca la RLS.
 *
 * Da usare SOLO dopo aver autorizzato chi chiama: qui dentro non c'è nessuna
 * protezione, è la chiave del padrone di casa.
 */
export function serviceClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } },
  );
}

export interface Chiamante {
  userId: string;
  email: string | null;
  isAdmin: boolean;
}

/**
 * Chi sta chiamando, e se è un amministratore.
 *
 * Il ruolo si chiede alla funzione `has_role` del database — la stessa che
 * usano tutte le policy. Un secondo modo di rispondere a "chi è admin" è un
 * secondo modo di sbagliare: prima o poi i due divergono, e diverge quello
 * che nessuno ricorda di aggiornare.
 */
export async function getCaller(req: Request, svc: SupabaseClient): Promise<Chiamante | null> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const { data, error } = await svc.auth.getUser(token);
  if (error || !data.user) return null;

  const { data: admin } = await svc.rpc("has_role", {
    _user_id: data.user.id,
    _role: "admin",
  });

  return {
    userId: data.user.id,
    email: data.user.email ?? null,
    isAdmin: admin === true,
  };
}
