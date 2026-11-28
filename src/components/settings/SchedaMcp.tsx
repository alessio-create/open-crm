import { useState } from "react";
import { Bot, Check, ChevronDown, Copy, Eye, Pencil, Plug, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAttivaAgente, useCollegamentoAgente, useDisattivaAgente } from "@/hooks/useAgente";
import { cn } from "@/lib/utils";
import { SchedaIntegrazione } from "./SchedaIntegrazione";

/**
 * Il collegamento dell'AI, in una scheda che sta chiusa finché non serve.
 *
 * Un bottone solo: «Crea il mio MCP». Chi non l'ha ancora fatto lo preme e
 * l'indirizzo compare qui sotto; chi l'ha già fatto preme e lo rivede. Il
 * gesto e l'apertura sono la stessa cosa, quindi non c'è nulla da capire
 * prima di premere.
 *
 * L'indirizzo resta nascosto finché il collegamento non è acceso, e non per
 * ragioni di sicurezza — non è un segreto, e senza autorizzazione non serve a
 * niente: è che mostrarlo prima farebbe credere di aver già fatto qualcosa.
 */

/** L'indirizzo del server, ricavato da dove l'app parla davvero. */
function indirizzoMcp(): string | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!url) return null;
  return `${url.replace(/\/+$/, "")}/functions/v1/mcp`;
}

const STRUMENTI: { nome: string; cosaFa: string; scrive: boolean }[] = [
  { nome: "list_deals", cosaFa: "Elenca le trattative, per stadio o per chiusura prevista", scrive: false },
  { nome: "get_deal", cosaFa: "Apre una trattativa per intero, con le ultime attività", scrive: false },
  { nome: "pipeline_summary", cosaFa: "Riassume la pipeline, con la previsione pesata", scrive: false },
  { nome: "list_companies", cosaFa: "Cerca fra aziende e contatti", scrive: false },
  { nome: "list_tasks", cosaFa: "Risponde a «cosa devo fare oggi»", scrive: false },
  { nome: "create_deal", cosaFa: "Apre una trattativa nuova", scrive: true },
  { nome: "move_deal", cosaFa: "Sposta una trattativa di stadio", scrive: true },
  { nome: "log_activity", cosaFa: "Registra una chiamata, un'email, un incontro", scrive: true },
  { nome: "send_email", cosaFa: "Manda un'email a un contatto in rubrica — solo se acceso", scrive: true },
];

export function SchedaMcp() {
  const { toast } = useToast();
  const [aperta, setAperta] = useState(false);
  const [copiato, setCopiato] = useState(false);
  const [dettagli, setDettagli] = useState(false);
  const indirizzo = indirizzoMcp();

  const { data: collegamento, isLoading: carico } = useCollegamentoAgente();
  const attiva = useAttivaAgente();
  const disattiva = useDisattivaAgente();
  const acceso = collegamento?.attivo === true;

  const copia = async () => {
    if (!indirizzo) return;
    try {
      await navigator.clipboard.writeText(indirizzo);
      setCopiato(true);
      window.setTimeout(() => setCopiato(false), 2000);
    } catch {
      // Fuori da https, o senza permesso, resta la selezione a mano.
      toast({
        title: "Copia non riuscita",
        description: "Selezionate l'indirizzo e copiatelo a mano.",
        variant: "destructive",
      });
    }
  };

  // Il bottone fa due cose in una: accende il collegamento se serve, e apre la
  // scheda. Chi lo preme la seconda volta trova solo l'indirizzo, senza dover
  // ripetere niente.
  const premi = () => {
    if (acceso) {
      setAperta((v) => !v);
      return;
    }
    attiva.mutate(undefined, {
      onSuccess: () => {
        setAperta(true);
        toast({
          title: "MCP creato",
          description: "L'indirizzo è qui sotto: incollatelo in Claude.",
        });
      },
      onError: () =>
        toast({ title: "Non è stato possibile crearlo", description: "Riprovate fra poco.", variant: "destructive" }),
    });
  };

  return (
    <SchedaIntegrazione
      icona={Bot}
      titolo="Claude e altre AI"
      descrizione="Parlate al gestionale invece di cliccarlo."
      stato={carico ? "…" : acceso ? "Attivo" : "Da creare"}
      attiva={acceso}
      aperta={aperta && acceso}
      azione={{
        etichetta: acceso ? (aperta ? "Nascondi l'indirizzo" : "Vedi il mio MCP") : "Crea il mio MCP",
        icona: acceso ? undefined : Plug,
        onClick: premi,
        inCorso: attiva.isPending || carico,
        disabilitato: !indirizzo,
      }}
    >
      <div className="mt-4 border-t border-border pt-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 truncate rounded bg-muted px-2.5 py-2 font-mono text-xs text-foreground">
            {indirizzo}
          </code>
          <Button variant="outline" size="sm" onClick={() => void copia()} className="shrink-0">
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

        <p className="mt-3 text-sm text-muted-foreground">
          In Claude aggiungete un connettore personalizzato e incollate questo indirizzo.
          Vi chiederà di entrare col vostro account e di autorizzare il collegamento:
          quella schermata è nostra, e dice esattamente cosa state concedendo.
        </p>

        <div className="mt-4 flex items-start gap-2 rounded-md border border-border bg-secondary/40 p-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <div className="text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">Lavora con i vostri permessi.</strong>{" "}
              L&rsquo;AI non vede né tocca nulla che voi non potreste già fare a mano.
            </p>
            <p className="mt-1.5">
              <strong className="text-foreground">Non manda niente fuori.</strong> Può
              leggere e muovere il lavoro qui dentro, ma non spedisce email né messaggi:
              è un permesso separato, spento finché non lo accendete. Anche acceso,
              scrive solo a chi è già in rubrica.
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={() => setDettagli((v) => !v)}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            aria-expanded={dettagli}
          >
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", dettagli && "rotate-180")}
              aria-hidden
            />
            {dettagli ? "Nascondi cosa può fare" : "Vedi cosa può fare"}
          </button>

          <button
            type="button"
            onClick={() =>
              disattiva.mutate(undefined, {
                onSuccess: () => {
                  setAperta(false);
                  toast({
                    title: "Collegamento spento",
                    description: "Da adesso l'AI non risponde più per il vostro account.",
                  });
                },
                onError: () =>
                  toast({
                    title: "Non è stato possibile spegnerlo",
                    description: "Riprovate fra poco.",
                    variant: "destructive",
                  }),
              })
            }
            disabled={disattiva.isPending}
            className="text-sm text-muted-foreground underline underline-offset-2 transition-colors hover:text-destructive disabled:opacity-50"
          >
            Spegni il collegamento
          </button>

          {collegamento?.ultimo_uso_at && (
            <span className="text-sm text-muted-foreground">
              Usato l&rsquo;ultima volta il{" "}
              {new Date(collegamento.ultimo_uso_at).toLocaleDateString("it-IT")}
            </span>
          )}
        </div>

        {dettagli && (
          <ul className="mt-3 space-y-2 border-t border-border pt-3">
            {STRUMENTI.map((s) => (
              <li key={s.nome} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                  {s.nome}
                </code>
                <span className="min-w-0 flex-1 text-muted-foreground">{s.cosaFa}</span>
                {s.scrive ? (
                  <Badge variant="outline" className="shrink-0 gap-1">
                    <Pencil className="h-3 w-3" aria-hidden /> scrive
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="shrink-0 gap-1">
                    <Eye className="h-3 w-3" aria-hidden /> legge
                  </Badge>
                )}
              </li>
            ))}
            <li className="pt-1 text-sm text-muted-foreground">
              Nessuno di questi strumenti cancella niente.
            </li>
          </ul>
        )}
      </div>
    </SchedaIntegrazione>
  );
}
