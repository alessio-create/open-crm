import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
// Il marchio del cliente, DOPO index.css: sovrascrive i colori del sistema
// senza toccare nessun componente. Per un cliente nuovo si cambia questa riga
// (vedi src/marchio/LEGGIMI.md).
import "./marchio/esempio.css";
import { PRODOTTO } from "./prodotto";

// Il titolo della scheda del browser. Sta qui e non in index.html perché
// `prodotto.ts` promette di essere l'unico posto da riempire per un cliente
// nuovo: se il titolo restasse scritto a mano nell'HTML, sarebbe un quarto
// posto da ricordare, e quello dimenticato sarebbe sempre questo.
document.title = `${PRODOTTO.nome} · ${PRODOTTO.promessa}`;

// E l'icona della linguetta, per lo stesso motivo. Qui c'era un
// `public/favicon.ico` con dentro la «D» di un altro prodotto: restava lì
// anche dopo aver vestito il cliente, perché nessuno pensa al favicon, e si
// vedeva su ogni scheda aperta. Disegnarla qui la lega alla sigla, come il
// logo dentro l'applicazione.
const icona = document.createElement("link");
icona.rel = "icon";
icona.type = "image/svg+xml";
icona.href =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
      `<rect width="100" height="100" rx="27" fill="#0F5FCC"/>` +
      `<text x="50" y="52" text-anchor="middle" dominant-baseline="central" ` +
      `font-family="system-ui,sans-serif" font-size="58" font-weight="700" fill="#fff">` +
      `${PRODOTTO.sigla}</text></svg>`,
  );
document.head.appendChild(icona);

createRoot(document.getElementById("root")!).render(<App />);
