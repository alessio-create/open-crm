import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ArrowRight, ArrowLeft, Building2, Kanban, Plus, X } from "lucide-react";

interface OnboardingWizardProps {
  onComplete: () => void;
}

// `esito` non è decorazione: Panoramica e Report cercano gli stadi finali PER
// ESITO, non per nome, così che il cliente possa rinominarli senza rompere i
// numeri. Questa procedura li creava senza — quindi su OGNI installazione
// nuova il tasso di successo restava 0% e la durata media un trattino, per
// sempre e senza un errore. La stessa colonna la riempie già
// `seed_default_pipeline` nel database: qui mancava la metà scritta in
// TypeScript.
type Stadio = { name: string; color: string; esito: "vinta" | "persa" | null };

const defaultStages: Stadio[] = [
  { name: "Potenziale", color: "#3b82f6", esito: null },
  { name: "Qualificato", color: "#8b5cf6", esito: null },
  { name: "Proposta", color: "#f97316", esito: null },
  { name: "Negoziazione", color: "#eab308", esito: null },
  { name: "Vinta", color: "#22c55e", esito: "vinta" },
  { name: "Persa", color: "#ef4444", esito: "persa" },
];

// Qui c'era un secondo passo, «Quanto è grande il vostro team?», con cinque
// scelte e la promessa «così adattiamo il gestionale alle vostre dimensioni».
// La risposta finiva in uno stato React e moriva alla chiusura: `handleFinish`
// non la scriveva da nessuna parte e niente nel prodotto la leggeva. Era una
// domanda finta nella primissima schermata che il cliente vede. Tolta, non
// salvata altrove: nessuno ha chiesto quel dato, e salvarlo avrebbe reso vera
// la riga «adattiamo» solo a parole.
export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [companyName, setCompanyName] = useState("");
  const [stages, setStages] = useState(defaultStages);
  const [newStageName, setNewStageName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleRemoveStage = (idx: number) => {
    if (stages.length <= 2) return;
    setStages(stages.filter((_, i) => i !== idx));
  };

  const handleAddStage = () => {
    if (!newStageName.trim()) return;
    const colors = ["#06b6d4", "#ec4899", "#14b8a6", "#f59e0b", "#6366f1", "#84cc16"];
    // Uno stadio aggiunto a mano è di passaggio: l'esito lo hanno solo i due
    // finali, e chi ne aggiunge uno non sta creando un secondo "vinta".
    setStages([...stages, { name: newStageName.trim(), color: colors[stages.length % colors.length], esito: null }]);
    setNewStageName("");
  };

  const handleFinish = async () => {
    if (!user) return;
    setSubmitting(true);

    try {
      // Il nome dell'azienda va sul profilo: è l'unica risposta del passo 1.
      if (companyName) {
        await supabase.from("profiles").update({ company: companyName }).eq("user_id", user.id);
      }

      // La pipeline con gli stadi scelti nel passo 2.
      const { data: pipeline, error: pipelineError } = await supabase
        .from("pipelines")
        .insert({ name: "Pipeline commerciale", created_by: user.id })
        .select()
        .single();

      if (pipelineError) throw pipelineError;

      const stageInserts = stages.map((s, i) => ({
        pipeline_id: pipeline.id,
        name: s.name,
        color: s.color,
        position: i,
        esito: s.esito ?? null,
      }));

      const { error: stagesError } = await supabase.from("pipeline_stages").insert(stageInserts);
      if (stagesError) throw stagesError;

      toast({ title: "Tutto pronto! 🎉", description: "La vostra pipeline è pronta." });
      onComplete();
    } catch (err: any) {
      toast({ title: "Configurazione non completata", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg border-0 shadow-2xl">
        <CardHeader className="text-center pb-2">
          {/* Pallini di avanzamento */}
          <div className="flex justify-center gap-2 mb-6">
            {[1, 2].map((s) => (
              <div
                key={s}
                className={`h-2 rounded-full transition-all ${s === step ? "w-8 bg-primary" : s < step ? "w-2 bg-primary" : "w-2 bg-muted"}`}
              />
            ))}
          </div>

          {step === 1 && (
            <>
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <Building2 className="h-7 w-7 text-primary" />
              </div>
              <CardTitle className="text-2xl">Parlateci della vostra azienda</CardTitle>
              <CardDescription>Serve a personalizzare il vostro spazio di lavoro.</CardDescription>
            </>
          )}
          {step === 2 && (
            <>
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                <Kanban className="h-7 w-7 text-primary" />
              </div>
              <CardTitle className="text-2xl">Personalizzate la pipeline</CardTitle>
              <CardDescription>Impostate i vostri stadi di vendita. Potrete modificarli in qualsiasi momento.</CardDescription>
            </>
          )}
        </CardHeader>

        <CardContent className="pt-4">
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="company">Nome dell'azienda</Label>
                <Input
                  id="company"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="es. Rossi e Associati"
                  autoFocus
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-2">
                {stages.map((stage, idx) => (
                  <div key={idx} className="flex items-center gap-3 rounded-lg border p-3">
                    <div className="h-4 w-4 rounded-full flex-shrink-0" style={{ backgroundColor: stage.color }} />
                    <span className="flex-1 text-sm font-medium">{stage.name}</span>
                    <Badge variant="secondary" className="text-xs">{idx + 1}</Badge>
                    <button onClick={() => handleRemoveStage(idx)} className="text-muted-foreground hover:text-destructive">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  placeholder="Aggiungete uno stadio…"
                  onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
                />
                <Button variant="outline" size="icon" onClick={handleAddStage}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Navigazione */}
          <div className="flex justify-between mt-8">
            {step > 1 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                <ArrowLeft className="h-4 w-4 mr-1" /> Indietro
              </Button>
            ) : (
              <div />
            )}

            {step < 2 ? (
              <Button onClick={() => setStep(step + 1)}>
                Avanti <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button onClick={handleFinish} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Crea la pipeline <ArrowRight className="h-4 w-4 ml-1" /></>}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
