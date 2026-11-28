/**
 * I messaggi che una persona legge quando qualcosa non va.
 *
 * Gli errori grezzi del database dicono cose come "new row violates row-level
 * security policy for table deals": vere, ma incomprensibili — e raccontano
 * al mondo com'è fatto il sistema. Qui diventano frasi che dicono **cosa è
 * successo e come si ripara**, senza scuse e senza gergo.
 */
export function sanitizeErrorMessage(raw: string): string {
  const testo = raw.toLowerCase();

  if (testo.includes("invalid login credentials"))
    return "Email o password non corrette.";

  if (testo.includes("email not confirmed"))
    return "Confermate l'email prima di entrare: trovate il link nella posta.";

  if (testo.includes("user already registered"))
    return "Esiste già un account con questa email: entrate invece di registrarvi.";

  if (testo.includes("password") && testo.includes("leak"))
    return "Questa password è comparsa in una fuga di dati pubblica: sceglietene un'altra.";

  if (testo.includes("rate limit") || testo.includes("too many"))
    return "Troppi tentativi ravvicinati. Aspettate un minuto e riprovate.";

  if (testo.includes("row-level security"))
    return "Non avete i permessi per questa operazione. Chiedete a un amministratore dello studio.";

  if (testo.includes("duplicate key"))
    return "Esiste già una voce con questi dati.";

  if (testo.includes("network") || testo.includes("fetch"))
    return "Connessione assente: controllate la rete e riprovate.";

  // L'ultima spiaggia: non si finge di sapere cosa è successo, ma si dice
  // almeno che riprovare ha senso e che i dati non sono andati persi.
  return "Qualcosa non ha funzionato. Riprovate: nulla è andato perso.";
}
