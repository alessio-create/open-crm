import { useState } from "react";
import { FileText, Loader2, Send } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TemplatePickerDialog } from "@/components/activities/TemplatePickerDialog";
import { useIntegrazioni, useSpedisciEmail } from "@/hooks/useIntegrazioni";
import { useToast } from "@/hooks/use-toast";
import type { Contact } from "@/hooks/useContacts";

/**
 * Scrivere a un contatto.
 *
 * Il destinatario non si sceglie: è il contatto da cui si è aperta la
 * schermata, e si vede scritto in chiaro sopra al messaggio. Non è una
 * limitazione dell'interfaccia — anche il server accetta solo un contatto in
 * rubrica, quindi qui non c'è nessun campo «A:» da riempire.
 */
export function SpedisciEmailDialog({
  contatto,
  open,
  onOpenChange,
  dealId,
}: {
  contatto: Contact;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dealId?: string;
}) {
  const { toast } = useToast();
  const { data: integrazioni } = useIntegrazioni();
  const spedisci = useSpedisciEmail();

  const [oggetto, setOggetto] = useState("");
  const [testo, setTesto] = useState("");
  const [modelli, setModelli] = useState(false);

  const posta = integrazioni?.find((i) => i.provider === "resend");
  const collegata = posta?.status === "connected";

  const invia = (e: React.FormEvent) => {
    e.preventDefault();
    spedisci.mutate(
      { contactId: contatto.id, subject: oggetto, body: testo, dealId },
      {
        onSuccess: (r) => {
          toast({
            title: `Email inviata a ${r.inviataA}`,
            description: r.attivitaRegistrata
              ? "L'abbiamo registrata nello storico del contatto."
              : "Attenzione: l'email è partita, ma non siamo riusciti a registrarla nello storico.",
          });
          onOpenChange(false);
          setOggetto("");
          setTesto("");
        },
        onError: (errore: Error) =>
          toast({ title: "Email non inviata", description: errore.message, variant: "destructive" }),
      },
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Scrivi a {contatto.first_name} {contatto.last_name}
            </DialogTitle>
          </DialogHeader>

          {!contatto.email ? (
            <p className="text-sm text-muted-foreground">
              Questo contatto non ha un&rsquo;email in rubrica: aggiungetela e riprovate.
            </p>
          ) : !collegata ? (
            <p className="text-sm text-muted-foreground">
              La posta non è ancora collegata. Si collega una volta sola, da
              Impostazioni &rarr; Integrazioni, e poi vale per tutti.
            </p>
          ) : (
            <form onSubmit={invia} className="space-y-4">
              <div className="rounded-md bg-muted px-3 py-2 text-sm">
                <span className="text-muted-foreground">A: </span>
                <span className="font-medium text-foreground">{contatto.email}</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="oggetto">Oggetto</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setModelli(true)}
                  >
                    <FileText className="mr-1 h-3 w-3" aria-hidden /> Usa un modello
                  </Button>
                </div>
                <Input
                  id="oggetto"
                  value={oggetto}
                  onChange={(e) => setOggetto(e.target.value)}
                  placeholder="es. Riepilogo del nostro incontro"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="testo">Messaggio</Label>
                <Textarea
                  id="testo"
                  value={testo}
                  onChange={(e) => setTesto(e.target.value)}
                  rows={8}
                  required
                />
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Annulla
                </Button>
                <Button type="submit" disabled={spedisci.isPending}>
                  {spedisci.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Send className="mr-2 h-4 w-4" aria-hidden />
                  )}
                  Invia
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <TemplatePickerDialog
        open={modelli}
        onOpenChange={setModelli}
        onSelect={(modello) => {
          setOggetto(modello.subject);
          setTesto(modello.body);
        }}
      />
    </>
  );
}
