import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "motion/react";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  Compass,
  Database,
  EarOff,
  FlaskConical,
  GitBranch,
  HelpCircle,
  Layers,
  MapPin,
  MessageSquareHeart,
  OctagonX,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { WayoraLogoMark } from "../components/SpatialNavRail";

type HeroScenario = "wheelchair" | "sensory" | "recovery";

const SCENARIO_DATA: Record<
  HeroScenario,
  {
    label: string;
    badge: string;
    activePath: string;
    secondaryPath: string;
    blockedPath: string;
    summary: string;
    floatTopLeft: { label: string; value: string };
    floatBottomRight: { label: string; value: string };
    checkpoints: { title: string; state: "verified" | "blocked" | "recovered"; detail: string }[];
  }
> = {
  wheelchair: {
    label: "Step-Free Power Wheelchair",
    badge: "Max grade 3.8% · 0 steps",
    activePath: "M 54 242 C 122 242, 148 164, 224 164 C 304 164, 336 108, 434 108",
    secondaryPath: "M 54 242 C 98 186, 150 96, 238 88 C 318 82, 368 108, 434 108",
    blockedPath: "M 54 242 C 156 242, 226 226, 314 230 L 434 176",
    summary:
      "Bypasses 7 un-ramped portal steps and MG Gate-2 lift outage via Kasturba smooth sidewalk and West Garden Ramp.",
    floatTopLeft: { label: "DEPENDENCY CHECK", value: "9 / 9 Stages Verified" },
    floatBottomRight: { label: "UNKNOWN DATA", value: "0.0% Unverified" },
    checkpoints: [
      { title: "Cubbon Metro Lift", state: "verified", detail: "Operational · 150cm cab" },
      { title: "Kasturba Smooth Walk", state: "verified", detail: "2.8% grade · 180cm clear" },
      { title: "Garden Ramp Entry", state: "verified", detail: "3.8% slope · Auto door" },
    ],
  },
  sensory: {
    label: "Low-Sensory & Predictable",
    badge: "Peak 51 dB · Crowd 1/5",
    activePath: "M 54 242 C 98 186, 150 96, 238 88 C 318 82, 368 108, 434 108",
    secondaryPath: "M 54 242 C 122 242, 148 164, 224 164 C 304 164, 336 108, 434 108",
    blockedPath: "M 54 242 C 156 242, 226 226, 314 230 L 434 176",
    summary:
      "Cross-ability filter rejects 79 dB cobblestone transit plaza and selects shaded 45 dB Bamboo Grove park path.",
    floatTopLeft: { label: "SENSORY CEILING", value: "45–51 dB Calm Corridor" },
    floatBottomRight: { label: "RECOVERY BENCH", value: "Every 280m Shaded" },
    checkpoints: [
      { title: "Bamboo Grove Path", state: "verified", detail: "45 dB · Canopy shaded" },
      { title: "St. Mark's Arcade", state: "verified", detail: "Low glare · Seating alcove" },
      { title: "Written Service Desk", state: "verified", detail: "Ground-floor quiet check-in" },
    ],
  },
  recovery: {
    label: "Reverse Accessibility Recovery",
    badge: "Minimum Change Engineered",
    activePath: "M 54 242 C 122 242, 148 164, 224 164 C 304 164, 344 186, 434 108",
    secondaryPath: "M 54 242 C 98 186, 150 96, 238 88 C 318 82, 368 108, 434 108",
    blockedPath: "M 54 242 C 156 242, 226 226, 314 230 L 434 176",
    summary:
      "Main stepped portal fails step-free check → WAYORA resolves alternative Garden Ramp entrance and ground-floor service desk.",
    floatTopLeft: { label: "BLOCKING STAGE", value: "Main Portal · 7 Steps" },
    floatBottomRight: { label: "NEGOTIATION FIX", value: "Garden Ramp + Ground Desk" },
    checkpoints: [
      { title: "Main Stepped Portal", state: "blocked", detail: "7 steps · No ramp present" },
      { title: "West Garden Ramp", state: "recovered", detail: "Step-free +35m bypass" },
      { title: "Ground-Floor Service", state: "recovered", detail: "Zero interior lift reliance" },
    ],
  },
};

function AnimatedCount({ target, suffix = "" }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setVal(target);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !started.current) {
          started.current = true;
          const start = performance.now();
          const dur = 650;
          const tick = (now: number) => {
            const p = Math.min(1, (now - start) / dur);
            setVal(Math.round(target * p));
            if (p < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.3 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [target]);

  return (
    <span ref={ref} className="font-mono-num">
      {val}
      {suffix}
    </span>
  );
}

const revealProps = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.16 },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
};

export function LandingPage() {
  const [scenario, setScenario] = useState<HeroScenario>("wheelchair");
  const heroVisualRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroVisualRef,
    offset: ["start end", "end start"],
  });
  const visualParallaxY = useTransform(scrollYProgress, [0, 1], [12, -18]);
  const current = SCENARIO_DATA[scenario];

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A]">
      {/* Refined Quiet Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#DFD8CA] bg-[#F7F4EC]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <WayoraLogoMark size={30} />
            <div className="flex items-baseline gap-2">
              <span className="font-display text-base font-semibold tracking-tight text-[#143326]">
                WAYORA
              </span>
              <span className="hidden sm:inline text-[11px] font-mono-num uppercase tracking-wider text-[#4F6258]">
                Spatial Intelligence
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#35443C] whitespace-nowrap"
          >
            <a href="#the-problem" className="hover:text-[#143326] transition-colors">
              Why WAYORA
            </a>
            <a href="#how-it-works" className="hover:text-[#143326] transition-colors">
              Architecture
            </a>
            <Link to="/onboarding" className="hover:text-[#143326] transition-colors">
              Accessibility DNA
            </Link>
            <Link to="/explorer" className="hover:text-[#143326] transition-colors">
              Infrastructure
            </Link>
            <Link to="/reverse" className="hover:text-[#143326] transition-colors">
              Reverse Access
            </Link>
            <Link to="/authority" className="hover:text-[#143326] transition-colors">
              Authority
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to="/onboarding"
              className="hidden sm:inline-flex text-sm font-medium text-[#143326] hover:underline whitespace-nowrap"
            >
              Configure DNA
            </Link>
            <Link
              to="/workspace"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#143326] px-4 py-2 text-sm font-medium text-[#F7F4EC] transition-colors hover:bg-[#1B4332] whitespace-nowrap"
            >
              <span>Explore Your Journey</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.6} />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
      {/* 1. HERO — Accessibility without boundaries (Centered Editorial Composition) */}
      <section className="relative overflow-hidden border-b border-[#DFD8CA] bg-gradient-to-b from-[#F7F4EC] via-[#F4EFE4] to-[#EFEAE0]">
        <div className="mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mx-auto max-w-4xl text-center"
          >
            <p className="inline-flex items-center gap-2 rounded-full border border-[#2D6A4F]/25 bg-[#F7F4EC] px-3.5 py-1 text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#2D6A4F]">
              <Compass className="h-3.5 w-3.5 text-[#143326]" />
              <span>Spatial Journey Intelligence Platform</span>
            </p>

            <h1 className="mt-6 font-display text-4xl font-semibold tracking-[-0.03em] text-[#143326] sm:text-5xl lg:text-[4rem] lg:leading-[1.04]">
              THE WORLD SHOULD BE{" "}
              <span className="font-editorial italic font-medium text-[#2D6A4F]">
                ACCESSIBLE
              </span>{" "}
              TO EVERYONE.
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#35443C] sm:text-lg">
              WAYORA transforms ordinary journeys into intelligent, accessibility-aware
              experiences. Discover barriers, understand dependencies and find pathways that
              work for everyone.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to="/workspace"
                className="inline-flex items-center gap-2 rounded-xl bg-[#143326] px-6 py-3.5 text-sm font-semibold text-[#F7F4EC] shadow-sm transition-colors hover:bg-[#1B4332]"
              >
                <Compass className="h-4 w-4 text-[#C8A86B]" />
                <span>Explore Your Journey</span>
              </Link>
              <a
                href="#the-problem"
                className="inline-flex items-center gap-2 rounded-xl border border-[#143326]/25 bg-[#F7F4EC] px-6 py-3.5 text-sm font-medium text-[#143326] transition-colors hover:border-[#143326]"
              >
                <span>Discover WAYORA</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </motion.div>

          {/* Central Sophisticated Spatial Journey Visualization */}
          <motion.div
            ref={heroVisualRef}
            style={{ y: visualParallaxY }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="relative mx-auto mt-12 max-w-5xl"
          >
            {/* Floating informational badge: Top-left */}
            <div className="hidden md:flex absolute -left-4 top-10 z-20 flex-col rounded-xl border border-[#283D32] bg-[#0E1612]/95 px-3.5 py-2.5 text-left text-[#F7F4EC] shadow-xl backdrop-blur-sm">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C8A86B]">
                {current.floatTopLeft.label}
              </span>
              <span className="mt-0.5 text-xs font-semibold">{current.floatTopLeft.value}</span>
            </div>

            {/* Floating informational badge: Bottom-right */}
            <div className="hidden md:flex absolute -right-4 bottom-12 z-20 flex-col rounded-xl border border-[#283D32] bg-[#143326]/95 px-3.5 py-2.5 text-left text-[#F7F4EC] shadow-xl backdrop-blur-sm">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#74C69D]">
                {current.floatBottomRight.label}
              </span>
              <span className="mt-0.5 text-xs font-semibold">{current.floatBottomRight.value}</span>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#283D32] bg-[#0E1612] p-5 sm:p-7 text-[#F7F4EC] shadow-2xl">
              {/* Controlled dark-forest atmospheric gradient */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
                style={{ background: "radial-gradient(circle, #40916C 0%, transparent 70%)" }}
              />

              {/* Scenario Switcher Header */}
              <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-[#C8A86B]">
                    <span>Live Spatial Graph Model</span>
                    <span>·</span>
                    <span>{current.badge}</span>
                  </div>
                  <div className="mt-1 font-display text-base font-semibold">
                    Cubbon Park Metro Concourse → Civic Health Atrium
                  </div>
                </div>

                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Switch spatial scenario preview"
                >
                  {(
                    [
                      { id: "wheelchair", label: "Step-Free" },
                      { id: "sensory", label: "Low-Sensory" },
                      { id: "recovery", label: "Reverse Access" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setScenario(item.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        scenario === item.id
                          ? "bg-[#C8A86B] text-[#0E1612]"
                          : "border border-white/10 bg-[#15211B] text-[#C5CEC9] hover:text-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Animated SVG Cartographic Diagram */}
              <div className="relative my-5 overflow-hidden rounded-xl border border-white/10 bg-[#131F19]">
                <motion.svg
                  viewBox="0 0 490 290"
                  className="w-full h-auto"
                  role="img"
                  aria-label={`Interactive spatial pathway visualization for ${current.label}`}
                  animate={{ scale: scenario === "recovery" ? 1.015 : 1 }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  <defs>
                    <pattern id="wayora-hero-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                      <path
                        d="M 30 0 L 0 0 0 30"
                        fill="none"
                        stroke="rgba(116, 198, 157, 0.08)"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect width="490" height="290" fill="url(#wayora-hero-grid)" />

                  {/* Urban topology blocks */}
                  <rect x="82" y="132" width="70" height="46" rx="6" fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.06)" />
                  <rect x="242" y="128" width="90" height="58" rx="6" fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.06)" />
                  <ellipse
                    cx="188"
                    cy="94"
                    rx="96"
                    ry="46"
                    fill="rgba(45, 106, 79, 0.16)"
                    stroke="rgba(116, 198, 157, 0.25)"
                    strokeDasharray="3 3"
                  />
                  <text x="142" y="60" fill="#74C69D" fontSize="8.5" fontFamily="monospace">
                    BAMBOO PARK CORRIDOR · 45 dB
                  </text>

                  {/* Blocked shortest path */}
                  <path
                    d={current.blockedPath}
                    fill="none"
                    stroke="#B4433C"
                    strokeWidth="2.4"
                    strokeDasharray="5 5"
                    opacity="0.72"
                  />

                  {/* Secondary alternative */}
                  <path
                    d={current.secondaryPath}
                    fill="none"
                    stroke="#40916C"
                    strokeWidth="2.2"
                    strokeDasharray="3 3"
                    opacity="0.55"
                  />

                  {/* Primary active pathway */}
                  <motion.path
                    key={scenario}
                    initial={{ pathLength: 0.15, opacity: 0.45 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                    d={current.activePath}
                    fill="none"
                    stroke="#C8A86B"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />

                  {/* Origin Marker */}
                  <circle cx="54" cy="242" r="9" fill="#1B4332" stroke="#F7F4EC" strokeWidth="2.5" />
                  <text x="24" y="266" fill="#F7F4EC" fontSize="9.5" fontWeight="600">
                    Origin: Metro Lift
                  </text>

                  {/* Verified Intermediate Checkpoint */}
                  <circle cx="224" cy="164" r="7.5" fill="#2D6A4F" stroke="#74C69D" strokeWidth="2" />
                  <text x="176" y="186" fill="#D7D2C5" fontSize="9">
                    Kasturba Rest Bench
                  </text>

                  {/* Active Barrier Marker */}
                  <g transform="translate(314, 230)">
                    <rect x="-8" y="-8" width="16" height="16" rx="4" fill="#B4433C" stroke="#F7F4EC" strokeWidth="1.5" />
                    <text x="-3.5" y="4" fill="#F7F4EC" fontSize="10" fontWeight="bold">!</text>
                  </g>
                  <text x="242" y="256" fill="#F6B4AF" fontSize="9">
                    MG Lift Outage · 79 dB Crowd
                  </text>

                  {/* Stepped Main Portal */}
                  <circle cx="434" cy="176" r="6" fill="#431B1A" stroke="#E06D65" strokeWidth="2" />
                  <text x="352" y="198" fill="#F6B4AF" fontSize="9">
                    Main Portal (7 Steps)
                  </text>

                  {/* Accessible Destination Node */}
                  <circle cx="434" cy="108" r="9.5" fill="#143326" stroke="#C8A86B" strokeWidth="2.5" />
                  <text x="326" y="88" fill="#E5C98B" fontSize="9.5" fontWeight="600">
                    Garden Ramp (3.8%) → Desk
                  </text>
                </motion.svg>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-white/10 bg-[#15211B] px-4 py-3 text-xs">
                <p className="text-[#E8E2D4]">{current.summary}</p>
                <Link
                  to="/workspace"
                  className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-[#C8A86B] hover:underline"
                >
                  <span>Open in Live Map</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {current.checkpoints.map((cp) => (
                  <div
                    key={cp.title}
                    className="rounded-xl border border-white/10 bg-[#15211B] p-3 text-xs"
                  >
                    <div className="flex items-center gap-2 font-medium">
                      {cp.state === "blocked" ? (
                        <OctagonX className="h-3.5 w-3.5 text-[#E06D65]" />
                      ) : cp.state === "recovered" ? (
                        <RotateCcw className="h-3.5 w-3.5 text-[#C8A86B]" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#74C69D]" />
                      )}
                      <span>{cp.title}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#9FB0A6]">{cp.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. THE PROBLEM — Why ordinary navigation fails */}
      <section id="the-problem" className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <motion.div {...revealProps} className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#2D6A4F]">
              01 · The Problem
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#143326] sm:text-4xl">
              Shortest distance is not a usable journey.
            </h2>
            <p className="text-base leading-relaxed text-[#35443C]">
              Conventional mapping engines optimize for kilometers and minutes. A single
              un-ramped curb, an out-of-service transit lift, an unlit construction trench,
              or a 79-decibel crowd bottleneck silently breaks the trip—and leaves the
              traveler stranded at the final entrance.
            </p>
            <Link
              to="/compare"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#143326] hover:underline"
            >
              <span>Inspect Route Comparison Matrix</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                icon: OctagonX,
                title: "Stepped Last-10-Meter Failures",
                desc: "Navigation stops at the street pin—ignoring the 7 granite steps at the main entrance when a step-free side ramp exists 35 meters away.",
              },
              {
                icon: HelpCircle,
                title: "False Map Certainty",
                desc: "Missing OpenStreetMap sidewalk or kerb tags are often treated as walkable. WAYORA explicitly flags missing data as UNKNOWN.",
              },
              {
                icon: EarOff,
                title: "Cross-Ability Blind Spots",
                desc: "A paved promenade passable by rolling wheels can fail a sensory-sensitive traveler at 79 dB crowd density.",
              },
              {
                icon: Clock3,
                title: "Stale Barrier Memory",
                desc: "Temporary scaffolding stays blocking routes forever—or temporary outages aren't reflected until someone checks on site.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/75 p-5"
                >
                  <Icon className="h-5 w-5 text-[#143326]" strokeWidth={1.6} />
                  <h3 className="mt-3 font-display text-base font-semibold text-[#143326]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#35443C]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </motion.div>
      </section>

      {/* 3. OUR INTELLIGENCE — Accessibility DNA */}
      <section className="border-y border-[#DFD8CA] bg-[#EFEAE0]/70">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <motion.div
            {...revealProps}
            className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-center"
          >
            <div className="lg:col-span-6 order-2 lg:order-1">
              <div className="rounded-2xl border border-[#283D32] bg-[#0E1612] p-6 text-[#F7F4EC] space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs font-mono-num uppercase tracking-wider text-[#C8A86B]">
                    Functional Accessibility DNA
                  </span>
                  <span className="text-[11px] text-[#74C69D]">Zero Medical Labels Required</span>
                </div>
                {[
                  { dim: "Maximum Incline Tolerance", value: "≤ 5.0% grade", width: "86%" },
                  { dim: "Minimum Clear Path Width", value: "≥ 105 cm", width: "78%" },
                  { dim: "Continuous Walk & Rest Cadence", value: "Rest every 200m", width: "70%" },
                  { dim: "Sensory & Acoustic Ceiling", value: "Noise < 68 dB", width: "82%" },
                  { dim: "Communication & Tactile Mode", value: "Simplified + Pictograms", width: "90%" },
                ].map((row) => (
                  <div key={row.dim} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#D7D2C5]">{row.dim}</span>
                      <span className="font-mono-num text-[#C8A86B]">{row.value}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#1B2A22]">
                      <div
                        className="h-full rounded-full bg-[#40916C]"
                        style={{ width: row.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
              <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#2D6A4F]">
                02 · Our Intelligence
              </p>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[#143326] sm:text-4xl">
                Accessibility DNA calibrated to{" "}
                <span className="font-editorial italic font-medium text-[#2D6A4F]">
                  how you actually move.
                </span>
              </h2>
              <p className="text-base leading-relaxed text-[#35443C]">
                Instead of broad checkboxes, WAYORA captures practical environmental thresholds:
                maximum ramp slope, path width, resting intervals, tactile paving priority,
                crowd/noise ceilings, and a portable Communication Passport.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  to="/onboarding"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#143326] px-4 py-2.5 text-xs font-semibold text-[#F7F4EC] hover:bg-[#1B4332]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#C8A86B]" />
                  <span>Setup Accessibility DNA</span>
                </Link>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#143326]/25 bg-[#F7F4EC] px-4 py-2.5 text-xs font-medium text-[#143326]"
                >
                  <span>Simulate Threshold Changes</span>
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. HOW WAYORA WORKS — Discover, Analyze, Navigate, Improve */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <motion.div {...revealProps} className="mx-auto max-w-2xl text-center mb-14">
          <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#2D6A4F]">
            03 · How WAYORA Works
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#143326] sm:text-4xl">
            Discover, analyze, navigate and improve every corridor
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              icon: Database,
              title: "Discover",
              desc: "Pull OpenStreetMap Overpass pathways, ramps, lifts, crossings, stations, and facilities alongside field-verified inspections.",
              to: "/explorer",
              cta: "Infrastructure Explorer",
            },
            {
              step: "02",
              icon: GitBranch,
              title: "Analyze",
              desc: "Evaluate all 9 connected journey stages deterministically against your Accessibility DNA and propagate barrier impacts.",
              to: "/dependencies",
              cta: "Dependency Graph",
            },
            {
              step: "03",
              icon: Compass,
              title: "Navigate",
              desc: "Compare Step-Free, Low-Sensory, Minimum-Effort, and calculated OSRM baselines with live GPS tracking and voice guidance.",
              to: "/workspace",
              cta: "Journey Workspace",
            },
            {
              step: "04",
              icon: ShieldCheck,
              title: "Improve",
              desc: "Log photo-backed reports into Temporary Accessibility Memory and rank municipal repairs by recovered journeys.",
              to: "/report",
              cta: "Barrier Reporting",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                {...revealProps}
                className="flex flex-col justify-between rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/60 p-6 transition-colors hover:border-[#2D6A4F]/50"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs font-semibold text-[#2D6A4F]">
                      {card.step}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#143326] text-[#C8A86B]">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-[#143326]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#35443C]">{card.desc}</p>
                </div>
                <Link
                  to={card.to}
                  className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#143326] hover:underline"
                >
                  <span>{card.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 5. SPATIAL INTELLIGENCE — Centered Interlude + Interactive Cross-Ability Card */}
      <section className="border-y border-[#283D32] bg-[#0E1612] text-[#F7F4EC]">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8 space-y-14">
          <motion.div {...revealProps} className="mx-auto max-w-3xl text-center">
            <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#C8A86B]">
              04 · Spatial Intelligence
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Calculated paths are never confused with verified accessible routes.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#C5CEC9]">
              WAYORA overlays OSRM road-network baselines alongside NetworkX accessibility-verified
              routes, clustered barrier reports, and live browser GPS accuracy rings on a single
              unified MapLibre canvas.
            </p>
          </motion.div>

          <motion.div
            {...revealProps}
            className="grid grid-cols-1 gap-5 md:grid-cols-3"
          >
            {[
              {
                icon: Scale,
                title: "10-Metric Route Matrix",
                detail:
                  "Compare compatibility %, step count, ramp grade, elevator dependencies, walking effort, rest stops, freshness, and unknown infrastructure %.",
                link: "/compare",
                cta: "Compare Routes",
              },
              {
                icon: MessageSquareHeart,
                title: "Adaptive Communication",
                detail:
                  "Generate simplified plain-language instructions, Web Speech TTS audio, regional translations (EN/HI/KN/TA/ES), and offline route packs.",
                link: "/communication",
                cta: "Communication Hub",
              },
              {
                icon: FlaskConical,
                title: "Accessibility Digital Twin",
                detail:
                  "Simulate elevator outages, blocked footpaths, or closed entrances with explicit SIMULATED badges before deploying field teams.",
                link: "/twin",
                cta: "Launch Digital Twin",
              },
            ].map((block) => {
              const Icon = block.icon;
              return (
                <div
                  key={block.title}
                  className="flex flex-col justify-between rounded-2xl border border-[#283D32] bg-[#15211B] p-6"
                >
                  <div>
                    <Icon className="h-5 w-5 text-[#C8A86B]" />
                    <h3 className="mt-3 font-display text-base font-semibold">{block.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#C5CEC9]">{block.detail}</p>
                  </div>
                  <Link
                    to={block.link}
                    className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8A86B] hover:underline"
                  >
                    <span>{block.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* 6. REVERSE ACCESSIBILITY — What happens when a journey becomes impossible? */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <motion.div
          {...revealProps}
          className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-center"
        >
          <div className="lg:col-span-6 space-y-5">
            <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#2D6A4F]">
              05 · Reverse Accessibility
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#143326] sm:text-4xl">
              What happens when a journey becomes impossible?
            </h2>
            <p className="text-base leading-relaxed text-[#35443C]">
              Standard apps show a dead-end error. WAYORA’s Accessibility Negotiation Engine
              diagnoses the exact failing stage and computes the minimum change that recovers the
              journey—never contacting any venue or service without your explicit approval.
            </p>
            <Link
              to="/reverse"
              className="inline-flex items-center gap-2 rounded-xl bg-[#143326] px-5 py-2.5 text-xs font-semibold text-[#F7F4EC] hover:bg-[#1B4332]"
            >
              <RotateCcw className="h-4 w-4 text-[#C8A86B]" />
              <span>Explore Reverse Accessibility</span>
            </Link>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              "Alternative step-free building entrances",
              "Alternative barrier-free transit interchanges",
              "Ground-floor service counter continuity",
              "Nearby accessible restrooms & rest alcoves",
              "Remote & digital intake alternatives",
              "Explicitly user-approved assistance drafts",
            ].map((item, i) => (
              <div
                key={item}
                className="flex items-start gap-3 rounded-xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-4 text-xs"
              >
                <span className="font-mono-num font-semibold text-[#2D6A4F]">0{i + 1}</span>
                <span className="font-medium text-[#143326]">{item}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* 7. COMMUNITY INTELLIGENCE & 8. AUTHORITY INTELLIGENCE */}
      <section className="border-y border-[#DFD8CA] bg-[#EFEAE0]/70">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* 7. Community Intelligence */}
          <motion.div
            {...revealProps}
            className="flex flex-col justify-between rounded-2xl border border-[#DFD8CA] bg-[#F7F4EC] p-7"
          >
            <div>
              <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-[#2D6A4F]">
                <Users className="h-4 w-4" />
                <span>06 · Community Intelligence</span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-semibold text-[#143326]">
                Reports that respect time and evidence.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#35443C]">
                Community barrier reports accept map-pinned coordinates, optional anonymous
                submission, offline queuing, and photo evidence inspection. Temporary Accessibility
                Memory tracks confirmations and automatically stops blocking routes once a barrier
                is verified cleared or expires.
              </p>
            </div>
            <div className="mt-6">
              <Link
                to="/report"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#143326] px-4 py-2 text-xs font-semibold text-[#143326] hover:bg-[#143326] hover:text-[#F7F4EC]"
              >
                <AlertOctagon className="h-3.5 w-3.5" />
                <span>Submit or Verify a Report</span>
              </Link>
            </div>
          </motion.div>

          {/* 8. Authority Intelligence */}
          <motion.div
            {...revealProps}
            className="flex flex-col justify-between rounded-2xl border border-[#283D32] bg-[#143326] p-7 text-[#F7F4EC]"
          >
            <div>
              <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-[#C8A86B]">
                <Building2 className="h-4 w-4" />
                <span>07 · Authority Intelligence</span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-semibold">
                Prioritize repairs by journeys unlocked.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#D7D2C5]">
                Civic and transit teams get a dedicated operations interface: barrier priority
                scoring across Accessibility DNA profiles, unknown infrastructure gap maps, a Repair
                Impact Simulator, redesign suggestions, and an immutable action audit log.
              </p>
            </div>
            <div className="mt-6">
              <Link
                to="/authority"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A86B] px-4 py-2 text-xs font-semibold text-[#0E1612] hover:bg-[#D8BA7F]"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Open Authority Intelligence</span>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 9. IMPACT — Genuine Architectural & Measurable Scope (Zero Invented Stats) */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <motion.div {...revealProps} className="mx-auto max-w-3xl text-center mb-12">
          <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#2D6A4F]">
            08 · Verifiable Impact &amp; Design Principles
          </p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#143326] sm:text-4xl">
            Honest engineering built around real-world constraints
          </h2>
          <p className="mt-3 text-sm text-[#4F6258]">
            Every metric below reflects the implemented WAYORA architecture and deterministic engine—no
            synthetic adoption claims.
          </p>
        </motion.div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              num: 9,
              suffix: " Stages",
              label: "End-to-End Dependency Chain",
              note: "Origin sidewalk through destination elevator & service",
            },
            {
              num: 6,
              suffix: " Paths",
              label: "Reverse Recovery Strategies",
              note: "Entrances, interchanges, ground desks & approved help",
            },
            {
              num: 5,
              suffix: " Languages",
              label: "Multilingual & TTS Support",
              note: "English, Hindi, Kannada, Tamil & Spanish packs",
            },
            {
              num: 12,
              suffix: " Modules",
              label: "Integrated Spatial Views",
              note: "Shared MapLibre & FastAPI + NetworkX engine",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/70 p-6 text-center"
            >
              <div className="font-display text-3xl font-semibold text-[#143326]">
                <AnimatedCount target={stat.num} suffix={stat.suffix} />
              </div>
              <div className="mt-2 text-xs font-semibold text-[#143326]">{stat.label}</div>
              <p className="mt-1 text-[11px] text-[#4F6258]">{stat.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 10. FINAL CTA — Build a world without barriers */}
      <section className="border-t border-[#283D32] bg-[#0E1612] text-[#F7F4EC]">
        <div className="mx-auto max-w-4xl px-4 py-24 text-center sm:px-6 lg:px-8">
          <motion.div {...revealProps} className="space-y-6">
            <p className="text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#C8A86B]">
              Creating Pathways Where Barriers Exist
            </p>
            <h2 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
              Build a world without barriers.
            </h2>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#C5CEC9]">
              Launch the live spatial journey workspace, configure your functional Accessibility DNA,
              or inspect real OpenStreetMap accessibility infrastructure right now.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/workspace"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C8A86B] px-6 py-3.5 text-sm font-semibold text-[#0E1612] hover:bg-[#D8BA7F]"
              >
                <Compass className="h-4 w-4" />
                <span>Explore Your Journey</span>
              </Link>
              <Link
                to="/onboarding"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-[#15211B] px-6 py-3.5 text-sm font-medium text-[#F7F4EC] hover:border-[#C8A86B]"
              >
                <Activity className="h-4 w-4 text-[#74C69D]" />
                <span>Create Accessibility DNA</span>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Project Links Footer */}
      </main>

      <footer className="border-t border-[#DFD8CA] bg-[#EFEAE0] text-[#143326]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <WayoraLogoMark size={26} />
                <span className="font-display font-semibold">WAYORA</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#4F6258]">
                Creating pathways where barriers exist. Deterministic spatial verification paired
                with human-centred communication.
              </p>
            </div>
            <div>
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider">Journey</h3>
              <ul className="mt-3 space-y-2 text-xs text-[#35443C]">
                <li><Link to="/workspace" className="hover:underline">Journey Workspace</Link></li>
                <li><Link to="/compare" className="hover:underline">Route Comparison</Link></li>
                <li><Link to="/dependencies" className="hover:underline">Dependency Intelligence</Link></li>
                <li><Link to="/reverse" className="hover:underline">Reverse Accessibility</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider">Person &amp; Voice</h3>
              <ul className="mt-3 space-y-2 text-xs text-[#35443C]">
                <li><Link to="/onboarding" className="hover:underline">Accessibility DNA Setup</Link></li>
                <li><Link to="/profile" className="hover:underline">Profile &amp; Simulation</Link></li>
                <li><Link to="/communication" className="hover:underline">Communication &amp; TTS Hub</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider">Civic Infrastructure</h3>
              <ul className="mt-3 space-y-2 text-xs text-[#35443C]">
                <li><Link to="/report" className="hover:underline">Barrier Reporting</Link></li>
                <li><Link to="/explorer" className="hover:underline">Infrastructure Explorer</Link></li>
                <li><Link to="/twin" className="hover:underline">Accessibility Digital Twin</Link></li>
                <li><Link to="/authority" className="hover:underline">Authority Intelligence</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#DFD8CA] pt-6 text-xs text-[#4F6258]">
            <span>WAYORA · Spatial Journey Intelligence</span>
            <span>Map data © OpenStreetMap contributors · Deterministic safety verification</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
