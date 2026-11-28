import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useContacts } from "@/hooks/useContacts";
import { useCreateActivity } from "@/hooks/useActivities";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TemplatePickerDialog } from "@/components/activities/TemplatePickerDialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, FileText } from "lucide-react";

interface LogActivityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDealId?: string;
  defaultContactId?: string;
}

export function LogActivityDialog({ open, onOpenChange, defaultDealId, defaultContactId }: LogActivityDialogProps) {
  const { user } = useAuth();
  const createActivity = useCreateActivity();
  const { toast } = useToast();

  const [type, setType] = useState<"call" | "email" | "meeting" | "note">("note");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [dealId, setDealId] = useState(defaultDealId || "");
  const [contactId, setContactId] = useState(defaultContactId || "");

  // Servono solo quando il dialogo si apre da solo, cioè dalla pagina Attività:
  // aperto dalla scheda di una trattativa o di un contatto l'aggancio ce l'ha
  // già, e chiedere di nuovo sarebbe una domanda con una risposta sola.
  const daSolo = !defaultDealId && !defaultContactId;
  const { data: contacts } = useContacts();
  const { data: deals } = useQuery({
    queryKey: ["all-deals-for-picker"],
    enabled: daSolo,
    queryFn: async () => {
      const { data, error } = await supabase.from("deals").select("id, title").order("title");
      if (error) throw error;
      return data;
    },
  });

  const trattativa = dealId && dealId !== "none" ? dealId : null;
  const contatto = contactId && contactId !== "none" ? contactId : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Lo schema pretende che un'attività stia appesa a qualcosa
    // (`activities_su_qualcosa`), e il commento della migrazione dice perché:
    // «un'attività appesa al nulla non si ritrova più». Dalla pagina Attività
    // questo dialogo mandava però sempre due null, quindi il database la
    // rifiutava OGNI volta — e senza un messaggio d'errore il bottone sembrava
    // semplicemente non fare niente.
    if (!trattativa && !contatto) {
      toast({
        title: "Manca l'aggancio",
        description: "Scegliete una trattativa o un contatto: un'attività appesa al nulla non si ritroverebbe più.",
        variant: "destructive",
      });
      return;
    }

    createActivity.mutate(
      {
        user_id: user.id,
        type,
        title,
        description: description || null,
        deal_id: trattativa,
        contact_id: contatto,
      },
      {
        onSuccess: () => {
          toast({ title: "Attività registrata" });
          onOpenChange(false);
          setTitle(""); setDescription(""); setType("note");
          setDealId(defaultDealId || ""); setContactId(defaultContactId || "");
        },
      }
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registra attività</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={(v: any) => setType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="call">📞 Chiamata</SelectItem>
                  <SelectItem value="email">📧 Email</SelectItem>
                  <SelectItem value="meeting">📅 Incontro</SelectItem>
                  <SelectItem value="note">📝 Nota</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Titolo *</Label>
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setTemplatePickerOpen(true)}>
                  <FileText className="h-3 w-3 mr-1" /> Usa un modello
                </Button>
              </div>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Chiamata di follow-up" required />
            </div>
            <div className="space-y-2">
              <Label>Descrizione</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
            </div>
            {daSolo && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Trattativa</Label>
                  <Select value={dealId} onValueChange={setDealId}>
                    <SelectTrigger><SelectValue placeholder="Nessuna" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nessuna</SelectItem>
                      {deals?.map((d) => <SelectItem key={d.id} value={d.id}>{d.title}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Contatto</Label>
                  <Select value={contactId} onValueChange={setContactId}>
                    <SelectTrigger><SelectValue placeholder="Nessuno" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nessuno</SelectItem>
                      {contacts?.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Almeno uno dei due: è come l&rsquo;attività si ritrova, dopo.
                </p>
              </div>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annulla</Button>
              <Button type="submit" disabled={createActivity.isPending}>
                {createActivity.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Registra attività"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <TemplatePickerDialog
        open={templatePickerOpen}
        onOpenChange={setTemplatePickerOpen}
        onSelect={(template) => {
          setTitle(template.subject);
          setDescription(template.body);
          setType("email");
        }}
      />
    </>
  );
}
