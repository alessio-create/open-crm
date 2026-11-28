import { Bell } from "lucide-react";

/**
 * Cosa arriva davvero nella campana.
 *
 * Qui prima c'erano quattro interruttori: `defaultChecked`, nessuno stato,
 * nessun `onCheckedChange`, nessuna tabella di preferenze dove scrivere. Si
 * spegnevano, si ricaricava la pagina e tornavano accesi. E tre dei quattro
 * tipi elencati — menzioni, cambio stadio, promemoria di chiusura — non li
 * genera nessuno: la migrazione 20260906020000_notifiche.sql crea due soli
 * trigger e scrive perché gli altri non ci sono.
 *
 * Non si costruisce la persistenza per far tornare vera la scritta: su due
 * notifiche sole una preferenza per utente non l'ha chiesta nessuno, e
 * salvarla lascerebbe comunque in piedi le tre promesse senza trigger dietro.
 * Resta l'elenco di quello che il gestionale manda e la dichiarazione di
 * quello che non fa.
 */
const notificheAttive = [
  "Un collega assegna una trattativa a voi.",
  "Un collega registra un'attività su una trattativa vostra.",
];

export function NotificationSettings() {
  return (
    <div className="space-y-4 max-w-md">
      <p className="text-sm text-muted-foreground">
        Il gestionale vi avvisa nella campana in alto a destra in due casi:
      </p>
      <ul className="space-y-2">
        {notificheAttive.map((n) => (
          <li key={n} className="flex items-start gap-2 text-sm">
            <Bell className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
            <span>{n}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Le ricevete tutte e due: non si possono ancora spegnere una per una.
        Nessuna notifica viene inviata per email.
      </p>
    </div>
  );
}
