import { SchedaEmail } from "./SchedaEmail";
import { SchedaMcp } from "./SchedaMcp";
import { SchedaWebhook } from "./SchedaWebhook";
import { useIntegrazioni, useSonoAmministratore } from "@/hooks/useIntegrazioni";
import { PRODOTTO } from "@/prodotto";

/**
 * Le integrazioni: una griglia di schede chiuse, una per strumento.
 *
 * Qui prima c'erano otto schede finte con un distintivo «Available» scritto a
 * mano e un bottone che non faceva niente. La forma a schede era giusta — è
 * quella che si legge a colpo d'occhio — ma il contenuto mentiva.
 *
 * Poi le due schede vere sono diventate due muri di testo aperti. La forma a
 * griglia torna, ma con la regola di sempre: **ci sono solo gli strumenti che
 * funzionano davvero**. Poche schede vere sono poche schede, non un buco:
 * riempire la pagina con connettori non costruiti è come avevamo cominciato.
 *
 * La terza scheda è il webhook, ed è di un altro genere: non è un fornitore,
 * è la porta per tutti quelli che un connettore proprio non lo avranno mai.
 */
export function IntegrazioniSettings() {
  const { data: integrazioni } = useIntegrazioni();
  const { data: amministratore } = useSonoAmministratore();
  const email = integrazioni?.find((i) => i.provider === "resend");
  const webhook = integrazioni?.find((i) => i.provider === "webhook");

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-muted-foreground">
        Gli strumenti esterni collegati a {PRODOTTO.nome}. Ne aggiungiamo uno alla
        volta, e solo quando funziona davvero.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <SchedaMcp />
        <SchedaEmail integrazione={email} amministratore={amministratore === true} />
        <SchedaWebhook integrazione={webhook} amministratore={amministratore === true} />
      </div>
    </div>
  );
}
