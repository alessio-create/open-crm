import { useState } from "react";
import { AlertTriangle, Loader2, Mail, Plug } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  useCollegaIntegrazione,
  useProvaIntegrazione,
  useScollegaIntegrazione,
  type Integrazione,
} from "@/hooks/useIntegrazioni";
import { SchedaIntegrazione } from "./SchedaIntegrazione";

/**
 * L'invio email, collegabile davvero.
 *
 * Stessa forma della scheda dell'AI: chiusa, un bottone solo, e quello che
 * serve compare lì dentro quando si preme. Il modulo con la chiave stava
 * aperto sempre, anche per chi non lo doveva usare mai.
 *
 * Tre stati e nient'altro: non collegata, collegata, guasta. Nessuno dei tre è
 * dedotto dall'interfaccia — vengono tutti dalla riga nel database, scritta
 * dalla funzione che ha parlato col fornitore. Un distintivo «collegato» che
 * l'interfaccia si inventa da sola è esattamente il difetto che avevamo prima.
 */
export function SchedaEmail({
  integrazione,
  amministratore,
}: {
  integrazione: Integrazione | undefined;
  amministratore: boolean;
}) {
  const { toast } = useToast();
  const collega = useCollegaIntegrazione();
  const prova = useProvaIntegrazione();
  const scollega = useScollegaIntegrazione();

  const [aperta, setAperta] = useState(false);
  const [chiave, setChiave] = useState("");
  const [mittente, setMittente] = useState("");

  const guasta = integrazione?.status === "broken";
  const collegata = integrazione?.status === "connected";
  const dominioVerificato = integrazione?.meta?.dominio_verificato === true;

  const invia = () => {
    if (!chiave.trim() || !mittente.trim()) {
      toast({
        title: "Mancano dei dati",
        description: "Servono la chiave di Resend e l'indirizzo del mittente.",
        variant: "destructive",
      });
      return;
    }
    collega.mutate(
      { provider: "resend", api_key: chiave.trim(), from: mittente.trim() },
      {
        onSuccess: (r) => {
          setChiave("");
          toast({ title: "Posta collegata", description: `Si spedisce da ${r.account}.` });
        },
        onError: (e: Error) =>
          toast({ title: "Collegamento non riuscito", description: e.message, variant: "destructive" }),
      },
    );
  };

  // Chi non è amministratore non ha nessun bottone: non gli si mostra un
  // gesto che gli verrebbe rifiutato.
  const etichetta = collegata ? "Gestisci la posta" : guasta ? "Sistema la posta" : "Collega la posta";

  return (
    <SchedaIntegrazione
      icona={Mail}
      titolo="Invio email"
      descrizione="Scrivete ai contatti dai modelli salvati."
      stato={guasta ? "Guasta" : collegata ? "Collegata" : "Da collegare"}
      attiva={collegata}
      guasta={guasta}
      aperta={aperta || !amministratore}
      azione={
        amministratore
          ? {
              etichetta: aperta ? "Chiudi" : etichetta,
              icona: aperta || collegata ? undefined : Plug,
              onClick: () => setAperta((v) => !v),
            }
          : undefined
      }
    >
      {!amministratore ? (
        <p className="mt-4 border-t border-border pt-4 text-sm text-muted-foreground">
          Chiedete a un amministratore dello studio di collegarla.
        </p>
      ) : (
        <div className="mt-4 border-t border-border pt-4">
          {/* ─── Guasta: si dice cosa è successo, non «errore» ────────────── */}
          {guasta && integrazione?.last_error && (
            <div className="mb-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
              <p className="text-sm text-muted-foreground">{integrazione.last_error}</p>
            </div>
          )}

          {/* ─── Collegata ─────────────────────────────────────────────── */}
          {collegata && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Si spedisce da <strong className="text-foreground">{integrazione?.account}</strong>.
                {!dominioVerificato && (
                  <>
                    {" "}
                    Il vostro dominio non è ancora verificato presso Resend: fino ad allora
                    la posta parte da un indirizzo di prova, che finisce più facilmente
                    nello spam.
                  </>
                )}
              </p>
              {integrazione?.last_ok_at && (
                <p className="text-sm text-muted-foreground">
                  Ultima verifica riuscita il{" "}
                  {new Date(integrazione.last_ok_at).toLocaleDateString("it-IT")}.
                </p>
              )}
            </div>
          )}

          {collegata || guasta ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={prova.isPending}
                onClick={() =>
                  prova.mutate("resend", {
                    onSuccess: () => toast({ title: "Funziona", description: "La chiave è ancora valida." }),
                    onError: (e: Error) =>
                      toast({ title: "La prova è fallita", description: e.message, variant: "destructive" }),
                  })
                }
              >
                {prova.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden />}
                {guasta ? "Riprova" : "Prova"}
              </Button>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive">
                    Scollega
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Scollegare l&rsquo;invio email?</AlertDialogTitle>
                    <AlertDialogDescription>
                      La chiave custodita viene cancellata e nessuna comunicazione partirà
                      più finché non ne collegate un&rsquo;altra. I messaggi già inviati
                      restano dove sono.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annulla</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() =>
                        scollega.mutate("resend", {
                          onSuccess: () => {
                            setAperta(false);
                            toast({ title: "Posta scollegata" });
                          },
                          onError: (e: Error) =>
                            toast({
                              title: "Non è stato possibile scollegarla",
                              description: e.message,
                              variant: "destructive",
                            }),
                        })
                      }
                    >
                      Scollega
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ) : (
            /* ─── Non collegata: il modulo ───────────────────────────── */
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="resend-key">Chiave API di Resend</Label>
                <Input
                  id="resend-key"
                  type="password"
                  value={chiave}
                  onChange={(e) => setChiave(e.target.value)}
                  placeholder="re_…"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="resend-from">Indirizzo del mittente</Label>
                <Input
                  id="resend-from"
                  value={mittente}
                  onChange={(e) => setMittente(e.target.value)}
                  placeholder="Studio Rossi &lt;info@studiorossi.it&gt;"
                />
              </div>
              <Button onClick={invia} disabled={collega.isPending}>
                {collega.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                Collega
              </Button>
              <p className="text-sm text-muted-foreground">
                La chiave si crea gratis su resend.com: 3.000 email al mese, senza carta di
                credito. Viene custodita cifrata e non torna più leggibile da qui, nemmeno
                a voi.
              </p>
            </div>
          )}
        </div>
      )}
    </SchedaIntegrazione>
  );
}
