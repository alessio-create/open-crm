import { PRODOTTO } from "@/prodotto";
import { useState, useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import heroDealImg from "@/assets/hero-deal.jpg";

import { DMark } from "@/components/DMark";

function FadedGrid({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`absolute inset-0 h-full w-full ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path d="M 80 0 L 0 0 0 80" fill="none" stroke="currentColor" strokeWidth="0.5" />
        </pattern>
        <linearGradient id="grid-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.8" />
          <stop offset="60%" stopColor="white" stopOpacity="0.2" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="grid-mask">
          <rect width="100%" height="100%" fill="url(#grid-fade)" />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid)" mask="url(#grid-mask)" />
    </svg>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
      {children}
    </span>
  );
}

// Qui c'erano una pila di notifiche animate ("Deal closed · Won · 5m ago —
// Helix Labs $67,200") e, dentro l'hero, una scheda "Pipeline value $284,500"
// con il suo grafico. Cinque aziende inventate, importi in dollari e un totale
// che nessuno calcolava: dati finti mostrati come se fossero il lavoro dello
// studio, per giunta in una valuta che il gestionale non usa. Non sono stati
// riscritti in euro — tradurre un numero inventato lo rende solo più
// credibile. L'hero resta la fotografia, che non afferma niente.

export default function Landing() {
  const { session, loading } = useAuth();
  
  const [showNav, setShowNav] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowNav(window.scrollY > 100);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!loading && session) return <Navigate to="/dashboard" replace />;

  return (
    <div className="force-light min-h-screen bg-background text-foreground antialiased">

      {/* Barra in alto — compare scorrendo */}
      <nav className={`fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 py-4 md:px-12 lg:px-20 bg-white/95 backdrop-blur-sm shadow-sm transition-all duration-300 ${showNav ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0'}`}>
        <div className="flex items-center gap-1.5">
          <DMark className="h-7 w-7 text-foreground" />
          <span className="font-bold text-lg tracking-tight text-foreground">
            {PRODOTTO.nome}
          </span>
        </div>
        {/* Erano due bottoni, «Sign in» e «Start now»: nel template uno portava
            all'accesso e l'altro alla registrazione. Qui puntano tutti e due a
            /auth, che fa entrambe le cose, quindi il secondo era solo rumore. */}
        <div className="flex items-center gap-3">
          <Link to="/auth">
            <Button size="sm" className="bg-foreground text-background hover:bg-foreground/90 rounded-full px-5">
              Entra
            </Button>
          </Link>
        </div>
      </nav>

      {/* ─── Apertura ─── */}
      <section className="relative overflow-hidden bg-white">
        <FadedGrid className="text-foreground/[0.04]" />
        <div className="relative z-10 px-6 md:px-12 lg:px-20 pt-10 pb-20 md:pt-16 md:pb-32">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Sinistra — il testo */}
            <div>
              <div className="flex items-center gap-2 mb-6">
                <DMark className="h-9 w-9 text-foreground" />
                <span className="font-bold text-xl tracking-tight text-foreground">{PRODOTTO.nome}</span>
              </div>
              <h1 className="font-sans text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.08] mb-6 text-balance">
                Tutto lo studio,<br />in un posto solo
              </h1>
              <p className="text-lg text-muted-foreground max-w-lg mb-10 leading-relaxed">
                {PRODOTTO.promessa}
              </p>
              <Link to="/auth">
                <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full text-base font-semibold px-8 h-12">
                  Entra nel gestionale
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>

            {/* Destra — la fotografia, senza niente sopra */}
            <div className="relative">
              <div className="rounded-2xl aspect-[4/3] overflow-hidden relative">
                {/* Qui sopra c'era un velo scuro, che serviva a far leggere le
                    schede sovrapposte alla foto: le notifiche di trattative
                    inventate e la scheda «Pipeline value $284,500». Tolte
                    quelle, il velo scuriva metà fotografia senza motivo. */}
                <img src={heroDealImg} alt="Due professionisti davanti a un portatile durante un incontro" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Cosa fa ─── */}
      <section className="relative z-[2] overflow-hidden rounded-t-[2rem] -mt-8 bg-surface-mint">
        <div className="relative z-10 px-6 md:px-12 lg:px-20 pt-20 pb-28 md:pt-28 md:pb-36">
          <div className="max-w-7xl mx-auto">
            <Pill>Pensato per lo studio</Pill>
            <h2 className="font-sans text-3xl md:text-4xl font-bold tracking-tight mb-16 max-w-lg mt-5 text-balance">
              Tutto quello che serve. Niente di più.
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {/* Riquadro 1 — si parte dai vostri dati */}
              <div className="group">
                <div className="rounded-tl-[2rem] rounded-tr-lg rounded-bl-lg rounded-br-[2rem] p-8 mb-5 aspect-[4/3] flex items-center justify-center overflow-hidden bg-surface-mint-strong">
                  <svg viewBox="0 0 280 200" className="w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
                    {/* I tre passaggi */}
                    <rect x="20" y="25" width="75" height="75" rx="12" fill="white" />
                    <rect x="44" y="42" width="28" height="28" rx="7" fill="hsl(170,30%,88%)" />
                    <rect x="49" y="50" width="18" height="4" rx="2" fill="hsl(170,15%,15%)" opacity="0.5" />
                    <rect x="49" y="58" width="10" height="4" rx="2" fill="hsl(170,15%,15%)" opacity="0.25" />
                    <text x="57" y="92" fill="hsl(170,15%,15%)" fontSize="10" fontWeight="600" fontFamily="sans-serif" textAnchor="middle">Importa</text>

                    <rect x="103" y="25" width="75" height="75" rx="12" fill="white" />
                    <rect x="118" y="48" width="45" height="6" rx="3" fill="hsl(170,30%,88%)" />
                    <rect x="118" y="48" width="30" height="6" rx="3" fill="hsl(170,15%,15%)" opacity="0.25" />
                    <rect x="118" y="60" width="45" height="6" rx="3" fill="hsl(170,30%,88%)" />
                    <rect x="118" y="60" width="38" height="6" rx="3" fill="hsl(170,15%,15%)" opacity="0.15" />
                    <text x="140" y="92" fill="hsl(170,15%,15%)" fontSize="10" fontWeight="600" fontFamily="sans-serif" textAnchor="middle">Configura</text>

                    <rect x="186" y="25" width="75" height="75" rx="12" fill="white" />
                    <circle cx="223" cy="55" r="14" fill="hsl(170,30%,88%)" />
                    <path d="M216 55 L221 60 L231 50" stroke="hsl(170,15%,15%)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    <text x="223" y="92" fill="hsl(170,15%,15%)" fontSize="10" fontWeight="600" fontFamily="sans-serif" textAnchor="middle">Pronto</text>

                    {/* La barra della pipeline, in basso */}
                    <rect x="40" y="120" width="200" height="50" rx="12" fill="white" />
                    <rect x="56" y="136" width="50" height="8" rx="4" fill="hsl(170,15%,15%)" opacity="0.7" />
                    <rect x="112" y="136" width="35" height="8" rx="4" fill="hsl(170,15%,15%)" opacity="0.35" />
                    <rect x="153" y="136" width="25" height="8" rx="4" fill="hsl(170,15%,15%)" opacity="0.15" />
                    <rect x="56" y="152" width="120" height="4" rx="2" fill="hsl(170,30%,88%)" />
                  </svg>
                </div>
                <h3 className="font-sans font-semibold text-lg mb-2">Si parte dai vostri dati</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">Importate contatti e trattative da un file CSV e definite gli stadi che usate davvero. Non serve un consulente per iniziare.</p>
              </div>

              {/* Riquadro 2 — il lavoro di tutti, in chiaro */}
              <div className="group">
                <div className="rounded-tl-[2rem] rounded-tr-lg rounded-bl-lg rounded-br-[2rem] p-8 mb-5 aspect-[4/3] flex items-center justify-center overflow-hidden bg-surface-mint-strong">
                  <svg viewBox="0 0 280 200" className="w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <clipPath id="av1"><circle cx="70" cy="38" r="24" /></clipPath>
                      <clipPath id="av2"><circle cx="140" cy="38" r="24" /></clipPath>
                      <clipPath id="av3"><circle cx="210" cy="38" r="24" /></clipPath>
                    </defs>
                    {/* Le persone */}
                    <circle cx="70" cy="38" r="27" fill="white" />
                    <circle cx="140" cy="38" r="27" fill="white" />
                    <circle cx="210" cy="38" r="27" fill="white" />                    <text x="70" y="45" textAnchor="middle" fontSize="18" fontWeight="600" fill="hsl(170,15%,35%)">MR</text>
                    <text x="140" y="45" textAnchor="middle" fontSize="18" fontWeight="600" fill="hsl(170,15%,35%)">GV</text>
                    <text x="210" y="45" textAnchor="middle" fontSize="18" fontWeight="600" fill="hsl(170,15%,35%)">LB</text>

                    {/* Le schede delle trattative */}
                    <rect x="55" y="82" width="75" height="36" rx="8" fill="white" />
                    <rect x="67" y="92" width="40" height="5" rx="2.5" fill="hsl(170,15%,15%)" opacity="0.6" />
                    <rect x="67" y="102" width="24" height="5" rx="2.5" fill="hsl(170,15%,15%)" opacity="0.2" />

                    <rect x="138" y="82" width="75" height="36" rx="8" fill="white" />
                    <rect x="150" y="92" width="44" height="5" rx="2.5" fill="hsl(170,15%,15%)" opacity="0.6" />
                    <rect x="150" y="102" width="30" height="5" rx="2.5" fill="hsl(170,15%,15%)" opacity="0.2" />

                    {/* Seconda riga, stesse posizioni */}
                    <rect x="55" y="126" width="75" height="32" rx="8" fill="white" opacity="0.6" />
                    <rect x="138" y="126" width="75" height="32" rx="8" fill="white" opacity="0.6" />

                    {/* Scheda in fondo, centrata */}
                    <rect x="93" y="166" width="82" height="26" rx="8" fill="white" opacity="0.35" />
                  </svg>
                </div>
                <h3 className="font-sans font-semibold text-lg mb-2">Il lavoro di tutti, in chiaro</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">Ogni trattativa ha un responsabile e ogni chiamata, email o incontro resta registrato. Vedete chi segue cosa e a che punto è.</p>
              </div>

              {/* Riquadro 3 — la previsione */}
              <div className="group">
                <div className="rounded-tl-[2rem] rounded-tr-lg rounded-bl-lg rounded-br-[2rem] p-8 mb-5 aspect-[4/3] flex items-center justify-center overflow-hidden bg-surface-mint-strong">
                  <svg viewBox="0 0 280 190" className="w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
                    {/* L'asse verticale portava le etichette $80k / $60k / $40k /
                        $20k: cifre inventate, e in dollari. Sono state tolte
                        invece che convertite in euro — il disegno serve a dire
                        "un andamento nel tempo", non un importo. Senza etichette
                        la griglia parte da x=20, così il riquadro non resta con
                        un margine vuoto a sinistra. */}
                    <line x1="20" y1="30" x2="262" y2="30" stroke="hsl(170 30% 76%)" strokeWidth="0.5" />
                    <line x1="20" y1="65" x2="262" y2="65" stroke="hsl(170 30% 76%)" strokeWidth="0.5" />
                    <line x1="20" y1="100" x2="262" y2="100" stroke="hsl(170 30% 76%)" strokeWidth="0.5" />
                    <line x1="20" y1="135" x2="262" y2="135" stroke="hsl(170 30% 76%)" strokeWidth="0.5" />

                    {/* Le colonne, appoggiate alla base y=155 */}
                    <rect x="65" y="108" width="22" height="47" rx="4" fill="white" opacity="0.6" />
                    <rect x="100" y="92" width="22" height="63" rx="4" fill="white" opacity="0.65" />
                    <rect x="135" y="78" width="22" height="77" rx="4" fill="white" opacity="0.7" />
                    <rect x="170" y="62" width="22" height="93" rx="4" fill="white" opacity="0.75" />
                    <rect x="205" y="48" width="22" height="107" rx="4" fill="white" opacity="0.85" />
                    <rect x="240" y="34" width="22" height="121" rx="4" fill="white" />

                    {/* La linea di tendenza, staccata dalle colonne */}
                    <path d="M76 100 C106 82, 121 74, 146 66 S181 50, 216 38 S241 24, 251 20" stroke="hsl(170,15%,15%)" strokeWidth="2" strokeLinecap="round" strokeDasharray="5 4" opacity="0.45" />
                    <circle cx="251" cy="20" r="4" fill="hsl(170,15%,15%)" opacity="0.55" />

                    {/* Etichette dell'asse orizzontale */}
                    <text x="76" y="168" fill="hsl(170,15%,15%)" fontSize="9" fontWeight="600" fontFamily="sans-serif" textAnchor="middle" opacity="0.5">Gen</text>
                    <text x="111" y="168" fill="hsl(170,15%,15%)" fontSize="9" fontWeight="600" fontFamily="sans-serif" textAnchor="middle" opacity="0.5">Feb</text>
                    <text x="146" y="168" fill="hsl(170,15%,15%)" fontSize="9" fontWeight="600" fontFamily="sans-serif" textAnchor="middle" opacity="0.5">Mar</text>
                    <text x="181" y="168" fill="hsl(170,15%,15%)" fontSize="9" fontWeight="600" fontFamily="sans-serif" textAnchor="middle" opacity="0.5">Apr</text>
                    <text x="216" y="168" fill="hsl(170,15%,15%)" fontSize="9" fontWeight="600" fontFamily="sans-serif" textAnchor="middle" opacity="0.5">Mag</text>
                    <text x="251" y="168" fill="hsl(170,15%,15%)" fontSize="9" fontWeight="600" fontFamily="sans-serif" textAnchor="middle" opacity="0.5">Giu</text>
                  </svg>
                </div>
                <h3 className="font-sans font-semibold text-lg mb-2">La previsione, mese per mese</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">Il valore delle trattative pesato sulla probabilità di chiusura, diviso per mese. Lo stesso numero che leggete in Previsione.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── L'ultimo invito ─── */}
      <section className="relative bg-foreground overflow-hidden rounded-t-[2rem] -mt-8 z-[4]">
        <div className="relative z-10 px-6 md:px-12 lg:px-20 py-20 md:py-28">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="font-sans text-3xl md:text-5xl font-bold tracking-tight mb-5 text-background text-balance">
              Il vostro lavoro merita più di un foglio di calcolo.
            </h2>
            <p className="text-background/60 text-lg mb-10 max-w-xl mx-auto text-balance">
              Contatti, aziende, trattative, attività e scadenze: una sola cosa da tenere aggiornata.
            </p>
            <Link to="/auth">
              <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full text-base font-semibold px-10 h-12">
                Entra
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Piè di pagina */}
      <footer className="bg-foreground border-t border-background/10 px-6 md:px-12 lg:px-20 py-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start justify-between gap-8">
          <div className="flex items-center gap-1.5">
            <DMark className="h-6 w-6 text-background" />
            <span className="font-bold text-sm tracking-tight text-background">{PRODOTTO.nome}</span>
          </div>
          <div className="flex gap-8 text-sm text-background/50">
            <Link to="/auth" className="hover:text-background transition-colors">Entra</Link>
            <a href={`mailto:${PRODOTTO.emailSupporto}`} className="hover:text-background transition-colors">Scriveteci</a>
          </div>
          <p className="text-xs text-background/40">© {new Date().getFullYear()} {PRODOTTO.nome}</p>
        </div>
      </footer>
    </div>
  );
}
