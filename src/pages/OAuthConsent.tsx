import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { PRODOTTO } from "@/prodotto";

/**
 * La pagina dove si autorizza un'intelligenza artificiale a lavorare qui.
 *
 * È l'ultimo passo del collegamento: il client (Claude, o un altro) manda
 * l'utente qui, la persona legge cosa sta concedendo e decide. Supabase la
 * chiama tramite `oauth_server_authorization_path`.
 *
 * La frase che conta è quella sui permessi. "Accedi al tuo account" non dice
 * niente e si clicca senza leggere; qui invece si dice la cosa vera e
 * rassicurante insieme: l'agente eredita i permessi di chi approva, quindi non
 * può vedere né toccare nulla che quella persona non potrebbe già fare a mano.
 * E non spedisce niente fuori dallo studio.
 */

type ClientAutorizzato = { name?: string };
type DettagliAutorizzazione = {
  client?: ClientAutorizzato;
  redirect_url?: string;
  redirect_to?: string;
};

/** L'API OAuth di Supabase non è ancora nei tipi del client: si accede così. */
type ApiOAuth = {
  getAuthorizationDetails: (
    id: string,
  ) => Promise<{ data: DettagliAutorizzazione | null; error: { message: string } | null }>;
  approveAuthorization: (
    id: string,
  ) => Promise<{ data: DettagliAutorizzazione | null; error: { message: string } | null }>;
  denyAuthorization: (
    id: string,
  ) => Promise<{ data: DettagliAutorizzazione | null; error: { message: string } | null }>;
};

const oauth = () => (supabase.auth as unknown as { oauth: ApiOAuth }).oauth;

export default function OAuthConsent() {
  const [params] = useSearchParams();
  const autorizzazioneId = params.get("authorization_id") ?? "";
  const [dettagli, setDettagli] = useState<DettagliAutorizzazione | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [occupato, setOccupato] = useState(false);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      if (!autorizzazioneId) {
        setErrore("Manca l'identificativo della richiesta.");
        return;
      }

      // Chi non è entrato non può autorizzare niente: prima l'accesso, poi si
      // torna qui con la richiesta intatta.
      const { data: sessione } = await supabase.auth.getSession();
      if (!sessione.session) {
        const dove = window.location.pathname + window.location.search;
        window.location.href = "/auth?next=" + encodeURIComponent(dove);
        return;
      }

      const { data, error } = await oauth().getAuthorizationDetails(autorizzazioneId);
      if (!vivo) return;
      if (error) {
        setErrore(error.message);
        return;
      }
      // Richiesta già approvata in passato: si rimanda indietro senza chiedere
      // di nuovo la stessa cosa.
      const subito = data?.redirect_url ?? data?.redirect_to;
      if (subito && !data?.client) {
        window.location.href = subito;
        return;
      }
      setDettagli(data);
    })();
    return () => {
      vivo = false;
    };
  }, [autorizzazioneId]);

  async function decidi(approvo: boolean) {
    setOccupato(true);
    const { data, error } = approvo
      ? await oauth().approveAuthorization(autorizzazioneId)
      : await oauth().denyAuthorization(autorizzazioneId);

    if (error) {
      setOccupato(false);
      setErrore(error.message);
      return;
    }
    const destinazione = data?.redirect_url ?? data?.redirect_to;
    if (!destinazione) {
      setOccupato(false);
      setErrore("Il server di autorizzazione non ha indicato dove tornare.");
      return;
    }
    window.location.href = destinazione;
  }

  const nomeClient = dettagli?.client?.name ?? "Un'applicazione";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" aria-hidden />
          <span className="text-sm font-medium text-foreground">{PRODOTTO.nome}</span>
        </div>

        {errore ? (
          <>
            <h1 className="mb-2 text-lg font-semibold text-foreground">
              Non riusciamo a leggere questa richiesta
            </h1>
            <p className="text-sm text-muted-foreground">{errore}</p>
            <p className="mt-4 text-sm text-muted-foreground">
              Riprovate il collegamento dall&rsquo;applicazione. Se continua, scrivete a{" "}
              <a
                href={`mailto:${PRODOTTO.emailSupporto}`}
                className="text-primary underline underline-offset-2"
              >
                {PRODOTTO.emailSupporto}
              </a>
              .
            </p>
          </>
        ) : !dettagli ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Un momento&hellip;
          </div>
        ) : (
          <>
            <h1 className="mb-2 text-lg font-semibold text-foreground">
              Volete collegare {nomeClient} a {PRODOTTO.nome}?
            </h1>
            <p className="mb-4 text-sm text-muted-foreground">
              Potrà leggere le trattative, le aziende, i contatti e le cose da fare, crearne
              di nuove e spostarle di stadio.
            </p>

            <div className="mb-6 flex items-start gap-2 rounded-md border border-border bg-secondary/40 p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Lavorerà <strong className="text-foreground">con i vostri permessi</strong>: non
                vedrà né toccherà nulla che voi non potreste già fare a mano. E non manda
                niente fuori dallo studio — niente email, niente messaggi.
              </p>
            </div>

            <div className="flex gap-2">
              <Button disabled={occupato} onClick={() => void decidi(true)} className="flex-1">
                {occupato && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                Autorizzo
              </Button>
              <Button
                variant="ghost"
                disabled={occupato}
                onClick={() => void decidi(false)}
                className="flex-1"
              >
                Non adesso
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
