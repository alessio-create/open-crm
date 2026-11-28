import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Il guscio di una scheda integrazione.
 *
 * Forma decisa: **chiusa di partenza, un solo bottone**. Titolo e stato sulla
 * prima riga, una riga di descrizione, e sotto l'unica cosa da premere. Tutto
 * il resto — l'indirizzo da copiare, il modulo della chiave, i dettagli —
 * compare dentro la stessa scheda quando si preme, non prima.
 *
 * Prima erano due schede lunghe, aperte, con dentro tutto insieme: si leggeva
 * un muro di testo per capire che c'era una cosa sola da fare. A colpo
 * d'occhio una scheda deve dire tre cose — cos'è, in che stato è, cosa posso
 * premere — e niente altro.
 *
 * Aperta la scheda occupa tutta la larghezza: un modulo o un indirizzo lungo
 * dentro mezza colonna si legge male.
 */
export function SchedaIntegrazione({
  icona: Icona,
  titolo,
  descrizione,
  stato,
  attiva,
  guasta = false,
  azione,
  aperta = false,
  children,
}: {
  icona: LucideIcon;
  titolo: string;
  descrizione: string;
  stato: string;
  /** Collegata e funzionante: bordo pieno, icona accesa. */
  attiva: boolean;
  /** Collegata ma rotta: si vede subito, senza dover leggere. */
  guasta?: boolean;
  /** L'unico bottone della scheda chiusa. */
  azione?: {
    etichetta: string;
    icona?: LucideIcon;
    onClick: () => void;
    inCorso?: boolean;
    disabilitato?: boolean;
  };
  /** Quando è vera, `children` compare sotto e la scheda si allarga. */
  aperta?: boolean;
  children?: React.ReactNode;
}) {
  const IconaAzione = azione?.icona;

  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border bg-card p-5",
        aperta && "sm:col-span-2",
        guasta ? "border-destructive/40" : attiva ? "border-border" : "border-dashed border-border",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg",
            guasta ? "bg-destructive/10" : attiva ? "bg-secondary" : "bg-muted",
          )}
        >
          <Icona
            className={cn(
              "h-4 w-4",
              guasta ? "text-destructive" : attiva ? "text-primary" : "text-muted-foreground",
            )}
            aria-hidden
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-foreground">{titolo}</h3>
            <Badge
              variant={guasta ? "destructive" : attiva ? "default" : "outline"}
              className="shrink-0"
            >
              {stato}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{descrizione}</p>
        </div>
      </div>

      {azione && (
        <Button
          variant="outline"
          className="mt-4 w-full"
          onClick={azione.onClick}
          disabled={azione.inCorso || azione.disabilitato}
        >
          {azione.inCorso ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          ) : IconaAzione ? (
            <IconaAzione className="mr-2 h-4 w-4" aria-hidden />
          ) : null}
          {azione.etichetta}
        </Button>
      )}

      {aperta && children}
    </div>
  );
}
