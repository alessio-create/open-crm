import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, UserPlus, Mail, Clock } from "lucide-react";
import { toast } from "sonner";
import { useInvita, useInvitiInSospeso } from "@/hooks/useInviti";
import { useSonoAmministratore } from "@/hooks/useIntegrazioni";

const roleLabels: Record<string, string> = {
  admin: "Amministratore",
  manager: "Manager",
  rep: "Commerciale",
};

export function TeamSettings() {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("rep");
  const { data: amministratore } = useSonoAmministratore();
  const invita = useInvita();
  const { data: inSospeso } = useInvitiInSospeso(amministratore === true);

  const { data: profiles, isLoading } = useQuery({
    queryKey: ["all-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const { data: roles } = useQuery({
    queryKey: ["all-roles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("*");
      if (error) throw error;
      return data;
    },
  });

  // Chi non ha nessuna riga in `user_roles` non ha un ruolo, e va detto.
  // Prima qui c'era `|| "rep"`: chiunque si fosse registrato da solo veniva
  // mostrato come "Commerciale" — un dato che l'interfaccia si inventava, non
  // che leggeva. Da questa schermata il ruolo non si può nemmeno cambiare,
  // quindi la ricaduta non era neanche correggibile da chi la subiva.
  const getRoleForUser = (userId: string) => roles?.find((r) => r.user_id === userId)?.role ?? null;

  const roleBadgeVariant = (role: string | null) => {
    switch (role) {
      case "admin": return "default";
      case "manager": return "secondary";
      default: return "outline";
    }
  };

  const handleInvite = () => {
    if (!inviteEmail.trim()) {
      toast.error("Inserite un indirizzo email.");
      return;
    }
    invita.mutate(
      { email: inviteEmail.trim(), role: inviteRole },
      {
        onSuccess: (r) => {
          toast.success(
            r.esisteva
              ? `${r.email} era già registrato: gli abbiamo dato il ruolo, può entrare subito.`
              : `Invito mandato a ${r.email}.`,
          );
          setInviteEmail("");
          setInviteRole("rep");
        },
        onError: (e: Error) => toast.error(e.message),
      },
    );
  };
  return (
    <div className="space-y-6 max-w-2xl">
      
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="h-5 w-5" /> Invitate una persona nello studio
          </CardTitle>
          <CardDescription>Mandate un invito a entrare nel vostro spazio di lavoro.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 space-y-1">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="collega@azienda.it"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleInvite()}
              />
            </div>
            <div className="w-full sm:w-36 space-y-1">
              <Label>Ruolo</Label>
              <Select value={inviteRole} onValueChange={setInviteRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Amministratore</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="rep">Commerciale</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={handleInvite} disabled={invita.isPending || amministratore === false} className="w-full sm:w-auto">
                <Mail className="h-4 w-4 mr-1" /> {invita.isPending ? "Invio…" : "Invia invito"}
              </Button>
            </div>
          </div>

          {amministratore === false && (
            <p className="text-sm text-muted-foreground">
              Solo un amministratore può invitare qualcuno.
            </p>
          )}
        </CardContent>
      </Card>

      
      {(inSospeso?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="h-5 w-5" /> Inviti in sospeso
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(inSospeso ?? []).map((invite) => (
              <div key={invite.email} className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">{invite.email}</p>
                    <p className="text-xs text-muted-foreground">Invitato il {new Date(invite.invitato_il).toLocaleDateString("it-IT")} · non è ancora entrato</p>
                  </div>
                </div>
                {/* Il giallo era scritto a mano (text-yellow-600 / border-yellow-500/40):
                    un colore fuori dai token del tema, che in scuro non segue niente.
                    Il distintivo dice già "In sospeso", il colore non aggiungeva nulla. */}
                <Badge variant="outline">In sospeso</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5" /> Le persone dello studio
          </CardTitle>
          <CardDescription>Chi fa parte della vostra organizzazione.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
          ) : !profiles?.length ? (
            <div className="flex flex-col items-center py-8">
              <Users className="h-8 w-8 text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">Nessuno oltre a voi: invitate il primo collega.</p>
            </div>
          ) : (
            profiles.map((p) => {
              const ruolo = getRoleForUser(p.user_id);
              return (
                <div key={p.id} className="flex items-center gap-3 rounded-lg border p-4">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={p.avatar_url || ""} />
                    <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                      {(p.full_name || "?")[0].toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.full_name || "Senza nome"}</p>
                    <p className="text-xs text-muted-foreground truncate">{p.company || "Nessuna azienda"}</p>
                  </div>
                  <Badge variant={roleBadgeVariant(ruolo) as any}>
                    {ruolo ? roleLabels[ruolo] ?? ruolo : "Nessun ruolo"}
                  </Badge>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
