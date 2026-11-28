// prodotto.ts — l'identità dell'OS, in un posto solo.
//
// QUESTO È IL FILE DA RIEMPIRE PER UN CLIENTE NUOVO. Il nome che il cliente
// legge in alto a sinistra, nella pagina di accesso e nel titolo della
// scheda del browser esce tutto da qui.
//
// Regola dello starter: nessun componente deve avere il nome di un prodotto
// scritto dentro. Se ti tocca cercarlo altrove, è un buco dello starter —
// segnalalo invece di ricopiarlo.

export const PRODOTTO = {
  /** Il nome che si legge nella barra laterale e nella pagina di accesso. */
  nome: "Open CRM",
  /** La sigla per il quadratino del logo quando la barra è stretta. */
  sigla: "O",
  /** Una riga: cos'è, detto al cliente. Titolo del browser e pagina vetrina. */
  promessa: "Il CRM open source",
  /** Dove scrive chi ha bisogno di aiuto. */
  emailSupporto: "support@example.com",
  /** Chi l'ha costruito. Compare in fondo alla pagina di accesso. */
  costruitoDa: "Open source, MIT",
} as const;
