import { PRODOTTO } from "@/prodotto";
import { cn } from "@/lib/utils";

/**
 * Il marchio: un quadrato cobalto di 30px con dentro la sigla del prodotto.
 *
 * Qui prima c'erano due tracciati che disegnavano a mano una «D» — la lettera
 * di un altro prodotto, rimasta dal template. `PRODOTTO.sigla` esisteva già,
 * ma non la leggeva nessuno: chi vestiva un cliente nuovo riempiva
 * `prodotto.ts` convinto di aver finito e si ritrovava comunque la D nella
 * barra laterale, nella pagina di accesso e nella vetrina. Ora la sigla arriva
 * da lì, e resta l'unico posto da cambiare.
 *
 * Il colore è --primary e non uno scritto a mano: il marchio segue il tema e
 * il colore del cliente. `className` serve solo per i margini.
 */
export function DMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-primary font-display text-base font-bold leading-none text-primary-foreground",
        className,
      )}
    >
      {PRODOTTO.sigla}
    </span>
  );
}
