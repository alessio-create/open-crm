import { useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useContacts } from "@/hooks/useContacts";
import { useDeals } from "@/hooks/useDeals";
import { usePipelines, usePipelineStages } from "@/hooks/usePipelineStages";
import { useCompanies } from "@/hooks/useCompanies";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Upload, Download, FileSpreadsheet, Loader2, Check, AlertCircle } from "lucide-react";
import { PageBanner } from "@/components/PageBanner";
import { z } from "zod";

const MAX_CSV_SIZE = 1 * 1024 * 1024; // 1 MB

const contactRowSchema = z.object({
  first_name: z.string().trim().min(1).max(100),
  last_name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  position: z.string().max(100).nullable(),
  tags: z.string().max(500).nullable(),
});

const dealRowSchema = z.object({
  title: z.string().trim().min(1).max(200),
  value: z.number().min(0).default(0),
  probability: z.number().int().min(0).max(100).default(50),
  close_date: z.string().max(20).nullable(),
  notes: z.string().max(2000).nullable(),
});

export default function DataImportExport() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: contacts } = useContacts();
  const { data: pipelines } = usePipelines();
  const pipeline = pipelines?.[0];
  const { data: deals } = useDeals(pipeline?.id);
  const { data: stages } = usePipelineStages(pipeline?.id);
  const { data: companies } = useCompanies();

  // Stato dell'importazione
  const fileRef = useRef<HTMLInputElement>(null);
  const [importType, setImportType] = useState<"contacts" | "deals">("contacts");
  const [csvData, setCsvData] = useState<string[][]>([]);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ success: number; errors: number; aziendeIgnote: number } | null>(null);

  const contactFields = ["first_name", "last_name", "email", "phone", "position", "company", "tags"];
  const dealFields = ["title", "company", "value", "probability", "close_date", "stage", "notes"];

  // Etichette italiane dei campi: le chiavi restano i nomi delle colonne del database.
  const fieldLabels: Record<string, string> = {
    first_name: "Nome",
    last_name: "Cognome",
    email: "Email",
    phone: "Telefono",
    position: "Ruolo",
    company: "Azienda",
    tags: "Etichette",
    title: "Titolo",
    value: "Valore",
    probability: "Probabilità",
    close_date: "Chiusura prevista",
    stage: "Stadio",
    notes: "Note",
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_CSV_SIZE) {
      toast({ title: "File troppo grande", description: "Il file CSV deve pesare meno di 1 MB.", variant: "destructive" });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split("\n").map((line) => line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, "")));
      if (lines.length < 2) {
        toast({ title: "CSV non valido", description: "Il file deve avere una riga di intestazione e almeno una riga di dati.", variant: "destructive" });
        return;
      }
      setCsvHeaders(lines[0]);
      setCsvData(lines.slice(1).filter((row) => row.some((cell) => cell)));
      setColumnMapping({});
      setImportResult(null);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!user || !csvData.length) return;
    setImporting(true);
    let success = 0;
    let errors = 0;
    let aziendeIgnote = 0;

    const getVal = (row: string[], field: string) => {
      const col = columnMapping[field];
      if (!col) return null;
      const idx = csvHeaders.indexOf(col);
      return idx >= 0 ? row[idx] || null : null;
    };

    // La colonna "Azienda" si poteva abbinare ma non veniva mai letta: il valore
    // finiva nel nulla e l'importazione si dichiarava riuscita lo stesso.
    // L'elenco delle aziende era già caricato qui sopra e mai usato: si abbina
    // per nome, come il file fa da sempre per lo stadio. Un nome che non è fra
    // le aziende registrate non ne inventa una: si conta, e lo si dice a fine
    // importazione invece di lasciarlo cadere in silenzio.
    const companyId = (row: string[]) => {
      const nome = getVal(row, "company")?.toLowerCase();
      if (!nome) return null;
      const azienda = companies?.find((c) => c.name.toLowerCase() === nome);
      if (!azienda) {
        aziendeIgnote++;
        return null;
      }
      return azienda.id;
    };

    try {
      if (importType === "contacts") {
        for (const row of csvData) {
          const firstName = getVal(row, "first_name");
          const lastName = getVal(row, "last_name");

          const parsed = contactRowSchema.safeParse({
            first_name: firstName,
            last_name: lastName,
            email: getVal(row, "email") || null,
            phone: getVal(row, "phone") || null,
            position: getVal(row, "position") || null,
            tags: getVal(row, "tags") || null,
          });
          if (!parsed.success) { errors++; continue; }

          const d = parsed.data;
          const tagsArr = d.tags ? d.tags.split(";").map((t: string) => t.trim()) : [];
          const { error } = await supabase.from("contacts").insert({
            first_name: d.first_name,
            last_name: d.last_name,
            email: d.email,
            phone: d.phone,
            position: d.position,
            company_id: companyId(row),
            tags: tagsArr,
            created_by: user.id,
          });
          if (error) errors++;
          else success++;
        }
      } else {
        if (!pipeline || !stages?.length) {
          toast({ title: "Nessuna pipeline", description: "Create prima una pipeline: le trattative hanno bisogno di uno stadio dove finire.", variant: "destructive" });
          setImporting(false);
          return;
        }
        const defaultStage = stages[0];
        for (const row of csvData) {
          const title = getVal(row, "title");
          const rawValue = getVal(row, "value");
          const rawProb = getVal(row, "probability");

          const parsed = dealRowSchema.safeParse({
            title,
            value: parseFloat(rawValue || "0") || 0,
            probability: parseInt(rawProb || "50") || 50,
            close_date: getVal(row, "close_date") || null,
            notes: getVal(row, "notes") || null,
          });
          if (!parsed.success) { errors++; continue; }

          const d = parsed.data;
          const stageName = getVal(row, "stage");
          const matchedStage = stageName
            ? stages.find((s) => s.name.toLowerCase() === stageName.toLowerCase())
            : null;

          const { error } = await supabase.from("deals").insert({
            title: d.title,
            pipeline_id: pipeline.id,
            company_id: companyId(row),
            stage_id: matchedStage?.id || defaultStage.id,
            owner_id: user.id,
            created_by: user.id,
            value: d.value,
            probability: d.probability,
            close_date: d.close_date,
            notes: d.notes,
          });
          if (error) errors++;
          else success++;
        }
      }

      setImportResult({ success, errors, aziendeIgnote });
      toast({ title: "Importazione completata", description: `${success} righe importate, ${errors} scartate.` });
    } catch {
      toast({ title: "Importazione non riuscita", description: "Controllate l'abbinamento delle colonne e riprovate.", variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const handleExportContacts = () => {
    if (!contacts?.length) { toast({ title: "Nessun contatto da esportare" }); return; }
    const headers = ["Nome", "Cognome", "Email", "Telefono", "Ruolo", "Azienda", "Etichette"];
    const rows = contacts.map((c) => [
      c.first_name, c.last_name, c.email || "", c.phone || "", c.position || "",
      c.companies?.name || "", (c.tags || []).join(";"),
    ]);
    downloadCSV(headers, rows, "contatti.csv");
  };

  const handleExportDeals = () => {
    if (!deals?.length) { toast({ title: "Nessuna trattativa da esportare" }); return; }
    const headers = ["Titolo", "Azienda", "Contatto", "Valore", "Probabilità", "Chiusura prevista", "Stadio", "Note"];
    const rows = deals.map((d) => {
      const stage = stages?.find((s) => s.id === d.stage_id);
      return [
        d.title, d.companies?.name || "", d.contacts ? `${d.contacts.first_name} ${d.contacts.last_name}` : "",
        String(d.value || 0), String(d.probability || 0), d.close_date || "", stage?.name || "", d.notes || "",
      ];
    });
    downloadCSV(headers, rows, "trattative.csv");
  };

  const downloadCSV = (headers: string[], rows: string[][], filename: string) => {
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTemplate = (type: "contacts" | "deals") => {
    if (type === "contacts") {
      // Le intestazioni erano in inglese, ma il prodotto invita proprio a
      // scaricare il modello, compilarlo e ricaricarlo: chi lo apriva trovava
      // first_name accanto alle tendine italiane. L'abbinamento è a mano e
      // lavora su columnMapping, non sui nomi di colonna, quindi il giro
      // completo regge.
      const headers = contactFields.map((f) => fieldLabels[f]);
      const sampleRows = [
        ["Giulia", "Rossi", "giulia.rossi@esempio.it", "+39 02 1234567", "Direttrice generale", "Rossi & Partners", "decisore;grande cliente"],
        ["Marco", "Bianchi", "marco.bianchi@esempio.it", "+39 06 7654321", "Responsabile IT", "Bianchi Srl", "tecnico;sponsor interno"],
        ["Anna", "Conti", "anna.conti@esempio.it", "", "Responsabile clienti", "Conti Spa", ""],
      ];
      downloadCSV(headers, sampleRows, "modello_contatti.csv");
    } else {
      const headers = dealFields.map((f) => fieldLabels[f]);
      const sampleRows = [
        ["Assistenza continuativa", "Rossi & Partners", "85000", "60", "2026-04-15", "Qualificato", "Primo incontro andato bene"],
        ["Contenzioso societario", "Bianchi Srl", "120000", "40", "2026-05-01", "Proposta", "In attesa dell'approvazione del budget"],
        ["Pacchetto formazione", "Conti Spa", "25000", "80", "2026-03-20", "Negoziazione", "Ultimi termini in revisione"],
      ];
      downloadCSV(headers, sampleRows, "modello_trattative.csv");
    }
    toast({ title: "Modello scaricato", description: `Compilate questo CSV e ricaricatelo per importare ${type === "contacts" ? "i contatti" : "le trattative"}.` });
  };

  const fields = importType === "contacts" ? contactFields : dealFields;
  const mappedCount = Object.values(columnMapping).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <PageBanner title="Importa ed esporta" description="Caricate contatti e trattative da un file CSV, oppure scaricate i vostri dati." />

      <Tabs defaultValue="import">
        <TabsList>
          <TabsTrigger value="import"><Upload className="h-4 w-4 mr-1" /> Importa</TabsTrigger>
          <TabsTrigger value="export"><Download className="h-4 w-4 mr-1" /> Esporta</TabsTrigger>
        </TabsList>

        <TabsContent value="import" className="space-y-6 mt-6">
          <div className="flex gap-3 items-center flex-wrap">
            <Select value={importType} onValueChange={(v: any) => { setImportType(v); setCsvData([]); setCsvHeaders([]); setColumnMapping({}); setImportResult(null); }}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="contacts">Contatti</SelectItem>
                <SelectItem value="deals">Trattative</SelectItem>
              </SelectContent>
            </Select>

            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileSelect} />
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <FileSpreadsheet className="h-4 w-4 mr-2" /> Scegli il file CSV
            </Button>

            <Button variant="ghost" size="sm" onClick={() => handleDownloadTemplate(importType)}>
              <Download className="h-4 w-4 mr-1" /> Scarica il modello
            </Button>
          </div>

          {csvHeaders.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Abbina le colonne</CardTitle>
                <CardDescription>Dite a quale campo {importType === "contacts" ? "dei contatti" : "delle trattative"} corrisponde ogni colonna del CSV. {csvData.length} righe trovate.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {fields.map((field) => (
                    <div key={field} className="flex items-center gap-2">
                      <span className="text-sm font-medium w-28">{fieldLabels[field] ?? field}</span>
                      <Select value={columnMapping[field] || ""} onValueChange={(v) => setColumnMapping({ ...columnMapping, [field]: v })}>
                        <SelectTrigger className="flex-1"><SelectValue placeholder="Scegli la colonna..." /></SelectTrigger>
                        <SelectContent>
                          {csvHeaders.map((h) => (
                            <SelectItem key={h} value={h}>{h}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>

                {/* Anteprima delle prime righe */}
                {csvData.length > 0 && (
                  <div className="rounded-lg border bg-card overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {csvHeaders.map((h) => <TableHead key={h} className="text-xs">{h}</TableHead>)}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {csvData.slice(0, 3).map((row, i) => (
                          <TableRow key={i}>
                            {row.map((cell, j) => <TableCell key={j} className="text-xs">{cell}</TableCell>)}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {importResult && (
                  <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm">
                    {/* La spunta verde solo se non si è perso NIENTE. Guardava
                        i soli scarti, quindi con tutte le righe entrate ma
                        qualche azienda non riconosciuta mostrava un successo
                        pieno accanto alla frase che diceva il contrario. */}
                    {importResult.errors === 0 && importResult.aziendeIgnote === 0 ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-orange-500" />
                    )}
                    <span>
                      Righe importate: {importResult.success}.
                      {importResult.errors > 0 && ` Scartate perché incomplete o non valide: ${importResult.errors}.`}
                      {importResult.aziendeIgnote > 0 && ` Righe con un'azienda non riconosciuta: ${importResult.aziendeIgnote}. Quel nome non corrisponde a nessuna delle vostre aziende.`}
                    </span>
                  </div>
                )}

                <Button onClick={handleImport} disabled={importing || mappedCount === 0}>
                  {importing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
                  Importa {csvData.length} {importType === "contacts" ? "contatti" : "trattative"}
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="export" className="space-y-4 mt-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Esporta i contatti</CardTitle>
                <CardDescription>{contacts?.length || 0} contatti disponibili</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={handleExportContacts} disabled={!contacts?.length}>
                  <Download className="h-4 w-4 mr-2" /> Scarica il CSV
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Esporta le trattative</CardTitle>
                <CardDescription>{deals?.length || 0} trattative disponibili</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={handleExportDeals} disabled={!deals?.length}>
                  <Download className="h-4 w-4 mr-2" /> Scarica il CSV
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
