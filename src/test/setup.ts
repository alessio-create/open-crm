import "@testing-library/jest-dom";

// Questo file gira prima di OGNI test, anche di quelli che non hanno un
// browser sotto (la validazione di una chiave API non ha bisogno del DOM).
// Senza questa guardia, un test in ambiente `node` si rompeva qui dentro
// invece che nel proprio codice — e l'errore indicava il file sbagliato.
if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}
