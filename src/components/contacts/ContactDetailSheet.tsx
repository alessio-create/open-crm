import { useState, useEffect } from "react";
import { Contact, useUpdateContact, useDeleteContact } from "@/hooks/useContacts";
import { useActivities } from "@/hooks/useActivities";
import { useTasks } from "@/hooks/useTasks";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { TaskItem } from "@/components/tasks/TaskItem";
import { CreateTaskDialog } from "@/components/tasks/CreateTaskDialog";
import { formatRelativeDate } from "@/lib/formatters";
import { useToast } from "@/hooks/use-toast";
import { SpedisciEmailDialog } from "@/components/contacts/SpedisciEmailDialog";
import { Building2, Mail, Phone, Briefcase, Tag, Pencil, X, Save, Trash2, Plus, FileText, Calendar, Clock, Send } from "lucide-react";
import { format } from "date-fns";
import { it } from "date-fns/locale";

interface ContactDetailSheetProps {
  contact: Contact | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const activityTypeLabels: Record<string, string> = {
  call: "Chiamata",
  email: "Email",
  meeting: "Incontro",
  note: "Nota",
};

export function ContactDetailSheet({ contact, open, onOpenChange }: ContactDetailSheetProps) {
  // Prima si chiedevano le ultime 20 attivita' di TUTTO lo studio e si filtrava qui in
  // JavaScript: bastavano venti attivita' piu' recenti su altri contatti e questo storico
  // spariva, sostituito da "Nessuna attivita' registrata per questo contatto" mentre i
  // dati erano a database. Il filtro va chiesto alla fonte, senza limite globale.
  const { data: activities } = useActivities({ contact_id: contact?.id });
  const { data: tasks } = useTasks({ contact_id: contact?.id });
  const updateContact = useUpdateContact();
  const deleteContact = useDeleteContact();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editPosition, setEditPosition] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);

  useEffect(() => {
    if (contact && editing) {
      setEditFirstName(contact.first_name);
      setEditLastName(contact.last_name);
      setEditEmail(contact.email || "");
      setEditPhone(contact.phone || "");
      setEditPosition(contact.position || "");
      setEditTags(contact.tags?.join(", ") || "");
      setEditNotes((contact as any).notes || "");
    }
  }, [contact, editing]);

  if (!contact) return null;

  const contactActivities = activities || [];

  const handleSave = () => {
    updateContact.mutate(
      {
        id: contact.id,
        first_name: editFirstName,
        last_name: editLastName,
        email: editEmail || null,
        phone: editPhone || null,
        position: editPosition || null,
        tags: editTags ? editTags.split(",").map((t) => t.trim()).filter(Boolean) : [],
        notes: editNotes || null,
      },
      { onSuccess: () => { toast({ title: "Contatto salvato" }); setEditing(false); } }
    );
  };

  const handleDelete = () => {
    deleteContact.mutate(contact.id, {
      onSuccess: () => { toast({ title: "Contatto eliminato" }); onOpenChange(false); },
    });
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) setEditing(false); onOpenChange(o); }}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto p-0">
        <div className="sticky top-0 z-10 border-b bg-background">
          <div className="flex items-center justify-end gap-1 px-4 py-2 border-b border-border/50">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(!editing)} title={editing ? "Annulla la modifica" : "Modifica"}>
              {editing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onOpenChange(false)} title="Chiudi">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="px-6 py-3">
            <h2 className="text-lg font-semibold truncate">{contact.first_name} {contact.last_name}</h2>
          </div>
        </div>

        <div className="px-6 py-5 space-y-4">
          {editing ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Nome</Label><Input value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} /></div>
                <div className="space-y-2"><Label>Cognome</Label><Input value={editLastName} onChange={(e) => setEditLastName(e.target.value)} /></div>
              </div>
              <div className="space-y-2"><Label>Email</Label><Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} /></div>
              <div className="space-y-2"><Label>Telefono</Label><Input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} /></div>
              <div className="space-y-2"><Label>Ruolo</Label><Input value={editPosition} onChange={(e) => setEditPosition(e.target.value)} /></div>
              <div className="space-y-2"><Label>Etichette (separate da virgola)</Label><Input value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="es. decisore, referente tecnico" /></div>
              <div className="space-y-2"><Label>Note</Label><RichTextEditor value={editNotes} onChange={setEditNotes} rows={4} /></div>
              <div className="flex gap-2">
                <Button onClick={handleSave} disabled={updateContact.isPending}><Save className="h-4 w-4 mr-1" /> Salva</Button>
                <Button variant="ghost" onClick={() => setEditing(false)}>Annulla</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                {contact.email ? (
                  <>
                    <a href={`mailto:${contact.email}`} className="text-primary hover:underline">{contact.email}</a>
                    {/* Scrivere da qui lascia traccia nello storico; il mailto no. */}
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEmailDialogOpen(true)}>
                      <Send className="h-3 w-3 mr-1" /> Scrivi
                    </Button>
                  </>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                <span>{contact.phone || "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Briefcase className="h-4 w-4 text-muted-foreground shrink-0" />
                <span>{contact.position || "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                <span>{contact.companies?.name || "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm flex-wrap">
                <Tag className="h-4 w-4 text-muted-foreground shrink-0" />
                {contact.tags && contact.tags.length > 0 ? (
                  contact.tags.map((tag) => <Badge key={tag} variant="secondary">{tag}</Badge>)
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
              {(contact as any).notes && (
                <div className="text-sm">
                  <div className="flex items-center gap-1.5 mb-1"><FileText className="h-4 w-4 text-muted-foreground" /><span className="text-muted-foreground">Note</span></div>
                  <p className="whitespace-pre-wrap">{(contact as any).notes}</p>
                </div>
              )}

              <Separator />

              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Creato il {format(new Date(contact.created_at), "d MMMM yyyy 'alle' HH:mm", { locale: it })}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Aggiornato il {format(new Date(contact.updated_at), "d MMMM yyyy 'alle' HH:mm", { locale: it })}</span>
                </div>
              </div>
            </div>
          )}

          <Separator />

          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold">Da fare</h4>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setTaskDialogOpen(true)}>
                <Plus className="h-3 w-3 mr-1" /> Aggiungi
              </Button>
            </div>
            {!tasks?.length ? (
              <p className="text-sm text-muted-foreground">Nessun da fare collegato: aggiungetene uno.</p>
            ) : (
              <div className="space-y-2">{tasks.map((t) => <TaskItem key={t.id} task={t} />)}</div>
            )}
          </div>

          <Separator />

          <div>
            <h4 className="text-sm font-semibold mb-3">Storico attività</h4>
            {contactActivities.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nessuna attività registrata per questo contatto.</p>
            ) : (
              <div className="space-y-3">
                {contactActivities.map((a) => (
                  <div key={a.id} className="text-sm">
                    <p className="font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground">{activityTypeLabels[a.type] || a.type} · {formatRelativeDate(a.created_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Separator />

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm"><Trash2 className="h-4 w-4 mr-1" /> Elimina contatto</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Eliminare il contatto?</AlertDialogTitle>
                <AlertDialogDescription>{contact.first_name} {contact.last_name} verrà eliminato definitivamente: l'operazione non si può annullare.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annulla</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete}>Elimina</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </SheetContent>
      <CreateTaskDialog open={taskDialogOpen} onOpenChange={setTaskDialogOpen} defaultContactId={contact.id} />
      <SpedisciEmailDialog contatto={contact} open={emailDialogOpen} onOpenChange={setEmailDialogOpen} />
    </Sheet>
  );
}
