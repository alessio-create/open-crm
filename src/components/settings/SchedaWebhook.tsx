import { useState } from "react";
import { Check, ChevronDown, Copy, KeyRound, Plug, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  useCollegaIntegrazione,
  useIntegrazioni,
  useScollegaIntegrazione,
  type Integrazione,
} from "@/hooks/useIntegrazioni";
import { SchedaIntegrazione } from "./SchedaIntegrazione";

/**
 * Il webhook in entrata, in una scheda che sta chiusa finché non serve.
 *
 * È il connettore universale, e la scheda deve dirlo in una riga: non
 * collegheremo mai nativamente ogni strumento da cui arriva un contatto, ma
 * tutti sanno fare una POST. Meta Ads, il modulo del sito, il centralino —
 * passano da n8n o Make e finiscono qui.
 *
 * La cosa che la scheda deve gestire bene è UNA: **il gettone si vede una
 * volta sola**. Dopo è cifrato e non lo rilegge nessuno, nemmeno
 * l'amministratore — è il punto di tenerlo in quella tabella. Quindi al momento
 * in cui compare va detto chiaramente, e va reso facile copiarlo subito.
 */

/** L'indirizzo della porta, ricavato da dove l'app parla davvero. */
function indirizzoWebhook(): string | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!url) return null;
  return `${url.replace(/\/+$/, "")}/functions/v1/lead-in`;
}

function RigaDaCopiare({
  valore,
  etichetta,
  mono = true,
}: {
  valore: string;
  etichetta: string;
  mono?: boolean;
}) {
  const { toast } = useToast();
  const [copiato, setCopiato] = useState(false);

  const copia = async () => {
    try {
      await navigator.clipboard.writeText(valore);
      setCopiato(true);
      window.setTimeout(() => setCopiato(false), 2000);
    } catch {
      // Fuori da https, o senza permesso, resta la selezione a mano.
      toast({
        title: "Copia non riuscita",
        description: "Selezionate il testo e copiatelo a mano.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <code
        className={`min-w-0 flex-1 truncate rounded bg-muted px-2.5 py-2 text-xs text-foreground ${
          mono ? "font-mono" : ""
        }`}
        aria-label={etichetta}
      >
        {valore}
      </code>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void copia()}
        className="shrink-0"
        aria-label={`${copiato ? "Copiato" : "Copia"}: ${etichetta}`}
      >
        {copiato ? (
          <>
            <Check className="mr-1 h-4 w-4" aria-hidden /> Copiato
          </>
        ) : (
          <>
            <Copy className="mr-1 h-4 w-4" aria-hidden /> Copia
          </>
        )}
      </Button>
    </div>
  );
}

export function SchedaWebhook({
  integrazione,
  amministratore,
}: {
  integrazione?: Integrazione;
  amministratore: boolean;
}) {
  const { toast } = useToast();
  const [aperta, setAperta] = useState(false);
  const [dettagli, setDettagli] = useState(false);
  // Vive solo in memoria, e solo fino al ricaricamento della pagina: è la
  // stessa vita che ha lato server, dove dopo la cifratura non esiste più.
  const [gettone, setGettone] = useState<string | null>(null);

  const collega = useCollegaIntegrazione();
  const scollega = useScollegaIntegrazione();
  const indirizzo = indirizzoWebhook();
  const acceso = integrazione?.status === "connected";
  const guasto = integrazione?.status === "broken";

  // Finche' non sappiamo se un webhook esiste gia', il bottone non deve
  // poterlo toccare. `integrazione` arriva come prop e vale `undefined` sia
  // quando la lista non e' ancora tornata sia quando la richiesta e' fallita:
  // in tutti e due i casi la scheda diceva «Da creare» con il bottone attivo,
  // e premerlo rigenerava il gettone di un webhook VIVO — irreversibile, con
  // gli scenari Make e n8n a 401 finche' qualcuno non li aggiorna. Il caso non
  // e' teorico: aprendo prima la scheda «Team», la risposta su chi e'
  // amministratore arriva dalla cache mentre questa lista parte fredda.
  // Stessa chiave di `IntegrazioniSettings`, quindi zero richieste in piu'.
  const { isPending: listaInArrivo, isError: listaFallita } = useIntegrazioni();
  const sappiamo = !listaInArrivo && !listaFallita;

  const crea = (rigenera: boolean) => {
    collega.mutate(
      { provider: "webhook" },
      {
        onSuccess: (r) => {
          setGettone(r.token ?? null);
          setAperta(true);
          toast({
            title: rigenera ? "Gettone rigenerato" : "Webhook creato",
            description: rigenera
              ? "Il gettone precedente non vale più: aggiornatelo dove lo usavate."
              : "Indirizzo e gettone sono qui sotto.",
          });
        },
        onError: (e) =>
          toast({
            title: "Non è stato possibile crearlo",
            description: e instanceof Error ? e.message : "Riprovate fra poco.",
            variant: "destructive",
          }),
      },
    );
  };

  // Il bottone fa due cose in una: crea il webhook se non c'è, e apre la
  // scheda. Chi lo preme la seconda volta trova l'indirizzo, senza ripetere
  // niente — e senza rigenerare per sbaglio il gettone che sta già usando.
  const premi = () => {
    if (!sappiamo) return;
    if (acceso || guasto) {
      setAperta((v) => !v);
      return;
    }
    crea(false);
  };

  return (
    <SchedaIntegrazione
      icona={Webhook}
      titolo="Webhook in entrata"
      descrizione="Fate arrivare qui i lead da qualunque strumento, con n8n o Make."
      stato={!sappiamo ? "…" : guasto ? "Guasto" : acceso ? "Attivo" : "Da creare"}
      attiva={acceso}
      guasta={guasto}
      aperta={aperta && (acceso || guasto)}
      azione={{
        etichetta: !sappiamo
          ? "…"
          : acceso || guasto
            ? aperta
              ? "Nascondi i dettagli"
              : "Vedi il webhook"
            : "Crea il webhook",
        icona: acceso || guasto ? undefined : Plug,
        onClick: premi,
        inCorso: collega.isPending || listaInArrivo,
        disabilitato: !indirizzo || !amministratore || !sappiamo,
      }}
    >
      <div className="mt-4 space-y-4 border-t border-border pt-4">
        <div>
          <p className="mb-2 text-sm font-medium text-foreground">L&rsquo;indirizzo da chiamare</p>
          <RigaDaCopiare valore={indirizzo ?? ""} etichetta="Indirizzo del webhook" />
          <p className="mt-2 text-sm text-muted-foreground">
            Metodo <code className="font-mono text-xs">POST</code>, corpo in JSON.
          </p>
        </div>

        {gettone ? (
          <div className="rounded-md border border-primary/40 bg-secondary/40 p-3">
            <div className="mb-2 flex items-start gap-2">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <p className="text-sm text-foreground">
                <strong>Copiatelo adesso: non lo rivedrete più.</strong> Da qui in poi resta
                cifrato, e non lo rilegge nessuno — nemmeno un amministratore. Se lo perdete,
                rigeneratelo: quello vecchio smette di funzionare.
              </p>
            </div>
            <RigaDaCopiare valore={gettone} etichetta="Gettone del webhook" />
            <p className="mt-2 text-sm text-muted-foreground">
              Va mandato come intestazione{" "}
              <code className="font-mono text-xs">x-webhook-token</code>.
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Il gettone è stato mostrato al momento della creazione e non è più leggibile. Se
            non ce l&rsquo;avete più, rigeneratelo qui sotto.
          </p>
        )}

        {guasto && integrazione?.last_error && (
          <p className="text-sm text-destructive">{integrazione.last_error}</p>
        )}

        <div>
          <button
            type="button"
            onClick={() => setDettagli((v) => !v)}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            aria-expanded={dettagli}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${dettagli ? "rotate-180" : ""}`}
              aria-hidden
            />
            {dettagli ? "Nascondi come si collega" : "Come si collega Meta Ads (o qualunque altro)"}
          </button>

          {dettagli && (
            <div className="mt-3 space-y-3 text-sm text-muted-foreground">
              <p>
                In <strong className="text-foreground">Make</strong> o{" "}
                <strong className="text-foreground">n8n</strong>: mettete davanti il modulo
                dello strumento (per Meta Ads è &laquo;Watch Leads&raquo;), e dietro un modulo{" "}
                <em>HTTP / Make a request</em> puntato a questo indirizzo, con
                l&rsquo;intestazione del gettone. Lo stesso vale per il modulo del sito, un
                centralino o un foglio di calcolo: cambia solo il primo pezzo.
              </p>
              <p className="text-foreground">I campi che leggiamo:</p>
              <pre className="overflow-x-auto rounded bg-muted p-3 font-mono text-xs text-foreground">
{`{
  "nome":     "Maria Rossi",
  "email":    "maria@esempio.it",
  "telefono": "+39 333 1234567",
  "azienda":  "Rossi S.r.l.",
  "note":     "Richiesta dal modulo contatti",
  "valore":   1500,
  "origine":  "Meta Ads"
}`}
              </pre>
              <p>
                Vanno bene anche i nomi inglesi (<code className="font-mono text-xs">name</code>,{" "}
                <code className="font-mono text-xs">phone</code>,{" "}
                <code className="font-mono text-xs">company</code>,{" "}
                <code className="font-mono text-xs">source</code>): sono quelli che i moduli
                pronti usano di serie. Serve almeno uno fra nome, email e telefono.
              </p>
              <p>
                Ogni chiamata crea un contatto, apre una trattativa nel primo stadio della
                pipeline e registra da dove è arrivata. L&rsquo;{" "}
                <code className="font-mono text-xs">origine</code> finisce come etichetta sul
                contatto, quindi conviene distinguerla per campagna.
              </p>
            </div>
          )}
        </div>

        {amministratore && (
          <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => crea(true)}
              disabled={collega.isPending}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              Rigenera il gettone
            </button>
            <button
              type="button"
              onClick={() =>
                scollega.mutate("webhook", {
                  onSuccess: () => {
                    setAperta(false);
                    setGettone(null);
                    toast({
                      title: "Webhook scollegato",
                      description: "L'indirizzo non accetta più niente.",
                    });
                  },
                  onError: () =>
                    toast({
                      title: "Non è stato possibile scollegarlo",
                      description: "Riprovate fra poco.",
                      variant: "destructive",
                    }),
                })
              }
              disabled={scollega.isPending}
              className="text-sm text-destructive transition-colors hover:text-destructive/80 disabled:opacity-50"
            >
              Scollega
            </button>
          </div>
        )}
      </div>
    </SchedaIntegrazione>
  );
}
