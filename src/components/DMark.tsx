import { PRODOTTO } from "@/prodotto";

/**
 * Il marchio: un quadrato con dentro la sigla del prodotto.
 *
 * Qui prima c'erano due tracciati che disegnavano a mano una «D» — la lettera
 * di un altro prodotto, rimasta dal template. `PRODOTTO.sigla` esisteva già,
 * ma non la leggeva nessuno: chi vestiva un cliente nuovo riempiva
 * `prodotto.ts` convinto di aver finito e si ritrovava comunque la D nella
 * barra laterale, nella pagina di accesso e nella vetrina. Ora la sigla arriva
 * da lì, e resta l'unico posto da cambiare.
 *
 * Nome, props e dimensione non cambiano: il componente è usato altrove.
 */
export function DMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* currentColor e non un colore scritto a mano: il marchio segue il tema. */}
      <rect x="10" y="10" width="80" height="80" rx="18" stroke="currentColor" strokeWidth="5" />
      <text
        x="50"
        y="50"
        textAnchor="middle"
        dominantBaseline="central"
        fill="currentColor"
        fontSize="46"
        fontWeight="700"
      >
        {PRODOTTO.sigla}
      </text>
    </svg>
  );
}
