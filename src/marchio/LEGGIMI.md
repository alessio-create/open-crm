# Il marchio del cliente

Un file per cliente. Dentro ci sono **solo colori**: nessun componente sa di
che colore è il prodotto, li legge da qui. Il carattere no — quello lo decide
`index.css`, e il perché sta più sotto.

## Come si veste un cliente nuovo

1. Copia `esempio.css` in `<cliente>.css` e cambia i valori.
2. In `src/main.tsx` importa il file del cliente **dopo** `index.css`.
3. Riempi `src/prodotto.ts` (nome, sigla, promessa, email).

Fatto. Nessun altro file va toccato.

## Non togliere `.force-light` dal blocco chiaro

Il primo blocco si apre con due selettori, `:root, .force-light`, e devono
restare tutti e due. `.force-light` è la vetrina: la pagina pubblica resta
chiara anche quando il resto del prodotto è in tema scuro, e per ottenerlo
`index.css` ridichiara i token dentro quella classe. Se il file del marchio
copre solo `:root`, la vetrina — la prima pagina che il cliente apre — resta
del colore dello starter mentre tutto il resto è del suo. È successo davvero:
è la ragione per cui la riga «nessun altro file va toccato» qui sopra prima
non era vera.

## Il carattere non si sceglie qui

I caratteri del prodotto sono quelli di Cream & Ink: Inter per il testo,
Space Grotesk per titoli e nome (`font-display`), JetBrains Mono per importi e
codici (`font-mono`). Li carica `index.html` e li nomina `tailwind.config.ts`.
Non aggiungere `@import` di font né regole sul `body` nel file del marchio:
questo file si carica fuori dai layer e scavalcherebbe quelli di serie,
lasciando i titoli con un carattere e il testo sotto con un altro. È il
difetto che ha fatto girare il prodotto su due caratteri insieme per tutte le
schermate.

## I colori si scrivono in HSL, senza `hsl()`

Tailwind li avvolge da solo. `--primary: 215 86% 43%` è corretto;
`--primary: #0f5fcc` **non** funziona.

## Quali variabili contano davvero

| Variabile | Cos'è |
|---|---|
| `--primary` | Il colore delle azioni: bottoni, link, stato attivo. È **il** colore del marchio. |
| `--primary-foreground` | Il testo sopra il colore primario. Deve restare leggibile: se il primario è chiaro, qui ci va scuro. |
| `--background` / `--foreground` | Fondo pagina e testo. Per un tema scuro si invertono. |
| `--card` / `--card-foreground` | Le superfici sopra il fondo. |
| `--muted` / `--muted-foreground` | I toni secondari: etichette, testo di servizio. |
| `--border` / `--input` | Le righe. Cambiano poco, ma se il fondo è scuro vanno schiarite. |
| `--ring` | L'alone del focus da tastiera. Tienilo uguale al primario. |
| `--radius` | Quanto sono arrotondati gli angoli. |

La sezione `.dark` va cambiata **insieme** a quella chiara: chi usa il tema
scuro non deve trovarsi il colore del cliente precedente.

## La prova che il vestito tiene

Il contrasto non è un dettaglio estetico: un testo che non si legge esclude
delle persone. Dopo aver messo i colori, guarda la pagina di accesso e la
pipeline in entrambi i temi. Se un'etichetta sparisce, il colore è sbagliato,
non lo schermo.
