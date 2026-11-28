import { Textarea } from "@/components/ui/textarea";

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
}

// Qui c'erano due linguette, "Write" e "Preview", e un piccolo parser markdown:
// l'anteprima mostrava grassetto, corsivo, elenchi e collegamenti già resi, ma la
// nota viene salvata come testo e riletta ovunque in chiaro (whitespace-pre-wrap,
// vedi DealDetailSheet e ContactDetailSheet). Chi scriveva **importante** lo vedeva
// in grassetto nell'anteprima e ritrovava gli asterischi dopo il salvataggio.
// Il prodotto non rende mai il markdown: si è tolta la promessa invece di costruire
// il rendering. Resta un campo di testo e basta.
// Il componente sopravvive solo perché lo chiamano tre schermate (note della
// trattativa, note del contatto, descrizione dell'attività): quando si toccheranno,
// va messa la Textarea direttamente e questo file cancellato.
export function RichTextEditor({ value, onChange, rows = 3, placeholder }: RichTextEditorProps) {
  return (
    <Textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      placeholder={placeholder}
    />
  );
}
