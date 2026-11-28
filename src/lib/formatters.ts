import { formatDistanceToNow, format } from "date-fns";
import { it } from "date-fns/locale";

/**
 * Come si scrivono soldi e date in questo prodotto.
 *
 * Stava tutto in inglese e in dollari: ogni valore di trattativa, la
 * previsione, i report. Non era un dettaglio di traduzione — era il prodotto
 * che mostrava la valuta sbagliata a uno studio italiano, in ogni schermata
 * dove compare un numero.
 *
 * Se un giorno servisse un'installazione fuori dall'euro, questi tre valori
 * sono il posto da cui parametrizzare: la lingua e la valuta stanno qui, non
 * sparse nei componenti.
 */
const LINGUA = "it-IT";
const VALUTA = "EUR";

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat(LINGUA, {
    style: "currency",
    currency: VALUTA,
    // Sulle trattative i centesimi sono rumore: si legge 12.000 €, non
    // 12.000,00 €.
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatRelativeDate(date: string | Date): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true, locale: it });
}

export function formatDate(date: string | Date): string {
  return format(new Date(date), "d MMM yyyy", { locale: it });
}
