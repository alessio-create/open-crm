import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/formatters";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { format, startOfMonth, addMonths } from "date-fns";
import { it } from "date-fns/locale";
import { TrendingUp, Euro, Target, BarChart3 } from "lucide-react";
import { PageBanner } from "@/components/PageBanner";

export default function Forecast() {
  const { data, isLoading } = useQuery({
    queryKey: ["forecast"],
    queryFn: async () => {
      // Si prendono TUTTE le trattative, comprese quelle senza data. Prima la
      // query le escludeva a monte, quindi non c'era modo di sapere che
      // esistevano: un lead arrivato dal webhook — che nasce senza data se
      // nessuno gliela mette — non compariva in nessuno dei tre riquadri, e la
      // pagina non lo diceva. Escluderle dai mesi è giusto (senza data non si
      // sa in quale mese metterle); tacere che ci sono, no.
      const { data: deals, error } = await supabase
        .from("deals")
        .select("value, probability, close_date, stage_id");
      if (error) throw error;

      // Raggruppa per mese
      const months: Record<string, { total: number; weighted: number; best: number; count: number }> = {};
      const now = new Date();
      // Prepara i sei mesi a venire
      for (let i = 0; i < 6; i++) {
        const m = format(addMonths(startOfMonth(now), i), "yyyy-MM");
        months[m] = { total: 0, weighted: 0, best: 0, count: 0 };
      }

      // Le due ragioni per cui una trattativa non entra in questi numeri, e
      // che vanno tenute separate: sono due problemi diversi per chi legge.
      let senzaData = 0;
      let fuoriFinestra = 0;

      deals?.forEach((d: any) => {
        const m = d.close_date?.substring(0, 7);
        if (!m) {
          senzaData += 1;
          return;
        }
        if (!months[m]) {
          fuoriFinestra += 1;
          return;
        }
        const val = Number(d.value) || 0;
        const prob = Number(d.probability) || 0;
        months[m].total += val;
        months[m].weighted += val * prob / 100;
        months[m].best += val;
        months[m].count += 1;
      });

      const chartData = Object.entries(months).map(([month, data]) => ({
        month: format(new Date(month + "-01"), "MMM yyyy", { locale: it }),
        weighted: Math.round(data.weighted),
        total: Math.round(data.total),
      }));

      const totalWeighted = Object.values(months).reduce((sum, m) => sum + m.weighted, 0);
      const totalPipeline = Object.values(months).reduce((sum, m) => sum + m.total, 0);
      const totalDeals = Object.values(months).reduce((sum, m) => sum + m.count, 0);

      return { chartData, totalWeighted, totalPipeline, totalDeals, senzaData, fuoriFinestra };
    },
  });

  const summaryCards = [
    { label: "Previsione ponderata", value: formatCurrency(data?.totalWeighted || 0), icon: TrendingUp, color: "hsl(var(--stage-prospect))" },
    { label: "Pipeline totale", value: formatCurrency(data?.totalPipeline || 0), icon: Euro, color: "hsl(var(--stage-won))" },
    { label: "Trattative in previsione", value: String(data?.totalDeals || 0), icon: Target, color: "hsl(var(--stage-qualified))" },
  ];

  return (
    <div className="space-y-6">
      <PageBanner title="Previsione" description="Le entrate attese, calcolate sulle trattative in pipeline." />

      {!isLoading && ((data?.senzaData ?? 0) > 0 || (data?.fuoriFinestra ?? 0) > 0) && (
        <p className="text-sm text-muted-foreground">
          Fuori da questi numeri:{" "}
          {(data?.senzaData ?? 0) > 0 && (
            <>
              <strong className="text-foreground">{data?.senzaData}</strong>{" "}
              {data?.senzaData === 1 ? "trattativa senza chiusura prevista" : "trattative senza chiusura prevista"}
              {(data?.fuoriFinestra ?? 0) > 0 ? ", " : ". Mettete una data perché entrino."}
            </>
          )}
          {(data?.fuoriFinestra ?? 0) > 0 && (
            <>
              <strong className="text-foreground">{data?.fuoriFinestra}</strong> oltre i sei mesi mostrati.
            </>
          )}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {summaryCards.map((s) => (
          <Card key={s.label} className="relative overflow-hidden">
            <div className="absolute left-0 top-0 h-full w-1" style={{ backgroundColor: s.color }} />
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
              <s.icon className="h-4 w-4" style={{ color: s.color }} />
            </CardHeader>
            <CardContent>
              {isLoading ? <Skeleton className="h-8 w-24" /> : <div className="font-mono text-2xl font-medium">{s.value}</div>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" /> Entrate previste mese per mese
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={data?.chartData}>
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k €`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                {/* Le due barre affiancate non avevano legenda: i nomi vivevano solo
                    nel tooltip, e la barra più alta (il totale) sembrava il dato
                    principale mentre quello che conta è il ponderato. */}
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {/* I colori erano scritti a mano, un indaco e un grigio chiaro: non
                    sono del marchio, quindi con un cliente dal marchio verde
                    stonavano, e il grigio spariva dentro il tooltip. Ora seguono i
                    token del tema e reggono chiaro e scuro. */}
                <Bar dataKey="weighted" name="Ponderato" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="total" name="Totale" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
