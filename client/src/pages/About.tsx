import React from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ShieldAlert,
  Sparkles,
  Layers,
  Cpu,
  CheckCircle2,
  Compass,
  Flag,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Bot,
  Clock,
  ShieldCheck,
  Activity,
  Lock,
  ArrowDown,
  BrainCircuit,
  Database,
  MousePointerClick,
  Wrench,
} from "lucide-react";

interface SectionMeta {
  id: string;
  index: number;
  name: string;
  shortName: string;
  icon: React.ComponentType<{ className?: string }>;
  tagline: string;
}

const SECTIONS_META: SectionMeta[] = [
  {
    id: "problem-statement",
    index: 1,
    name: "Problem Statement",
    shortName: "Problem",
    icon: ShieldAlert,
    tagline: "Why automated bots beat real railway passengers",
  },
  {
    id: "proposed-solution-objectives",
    index: 2,
    name: "Proposed Solution & Objectives",
    shortName: "Solution",
    icon: Sparkles,
    tagline: "Silent bot detection without annoying CAPTCHAs",
  },
  {
    id: "system-architecture",
    index: 3,
    name: "System Architecture",
    shortName: "Architecture",
    icon: Layers,
    tagline: "Visual flow of booking, caching, and bot detection",
  },
  {
    id: "methodology-working",
    index: 4,
    name: "Methodology & Working",
    shortName: "Methodology",
    icon: Cpu,
    tagline: "How our 5-signal detector catches bots in real time",
  },
  {
    id: "current-implementation",
    index: 5,
    name: "Current Implementation & Progress",
    shortName: "Progress",
    icon: CheckCircle2,
    tagline: "What is built, tested, and working right now",
  },
  {
    id: "challenges-future-scope",
    index: 6,
    name: "Challenges & Future Scope",
    shortName: "Challenges",
    icon: Compass,
    tagline: "Problems we solved and what comes next",
  },
  {
    id: "conclusion-next-milestones",
    index: 7,
    name: "Conclusion & Next Milestones",
    shortName: "Conclusion",
    icon: Flag,
    tagline: "Summary and upcoming roadmap",
  },
];

export const About: React.FC = () => {
  const { sectionId } = useParams<{ sectionId?: string }>();
  const navigate = useNavigate();

  const activeId =
    sectionId && SECTIONS_META.some((s) => s.id === sectionId)
      ? sectionId
      : "problem-statement";
  const currentIndex = SECTIONS_META.findIndex((s) => s.id === activeId);
  const currentSection = SECTIONS_META[currentIndex];

  const prevSection = currentIndex > 0 ? SECTIONS_META[currentIndex - 1] : null;
  const nextSection =
    currentIndex < SECTIONS_META.length - 1 ? SECTIONS_META[currentIndex + 1] : null;

  return (
    <div className="min-h-screen bg-slate-50/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto w-full space-y-6 sm:space-y-8">
        {/* Page Top Heading */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 text-[#0b2144] dark:text-blue-300 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[#f95c19]" />
            MDC Project — CSE Cybersecurity Batch 2025
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-black text-[#0b2144] dark:text-white tracking-tight">
            About <span className="text-[#f95c19]">RailSecurix</span>
          </h1>
          <p className="max-w-xl mx-auto text-xs sm:text-sm md:text-base text-slate-600 dark:text-slate-400 font-medium">
            Railway Reservation Portal with Real-Time Behavioural Bot Detection
          </p>
        </div>

        {/* 7-Section Navigation Bar */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-2 shadow-md border border-slate-200/90 dark:border-slate-800 sticky top-20 z-30 backdrop-blur-md">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
            {SECTIONS_META.map((sec) => {
              const Icon = sec.icon;
              const isActive = sec.id === activeId;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => navigate(`/about/${sec.id}`)}
                  title={sec.name}
                  className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#0b2144] text-white shadow-sm dark:bg-[#122e57] dark:border dark:border-[#1e467d]"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-lg shrink-0 ${
                      isActive
                        ? "bg-white/10 text-orange-400"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="truncate">{sec.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Section Content */}
        <main className="space-y-6 animate-in fade-in duration-200" key={activeId}>
          {/* Section Hero Banner */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-7 shadow-sm border border-slate-200/90 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4">
              <div className="p-3 rounded-2xl bg-orange-100 dark:bg-orange-950/60 text-[#f95c19] shrink-0 border border-orange-200/60 dark:border-orange-800">
                <currentSection.icon className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className="space-y-0.5">
                <span className="text-[11px] font-black uppercase tracking-widest text-[#f95c19]">
                  Section 0{currentSection.index} / 0{SECTIONS_META.length}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#0b2144] dark:text-white">
                  {currentSection.name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {currentSection.tagline}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-stretch md:self-auto justify-end border-t md:border-t-0 pt-3 md:pt-0 border-slate-100 dark:border-slate-800">
              {prevSection && (
                <button
                  onClick={() => navigate(`/about/${prevSection.id}`)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{prevSection.shortName}</span>
                </button>
              )}
              {nextSection && (
                <button
                  onClick={() => navigate(`/about/${nextSection.id}`)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0b2144] hover:bg-[#122e57] text-white flex items-center gap-1.5 transition cursor-pointer"
                >
                  <span>{nextSection.shortName}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* ================================================================ */}
          {/* 1. PROBLEM STATEMENT                                             */}
          {/* ================================================================ */}
          {activeId === "problem-statement" && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-6">
              <div className="space-y-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  The Primary Challenge
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                  Automated Ticket Scalping vs. Genuine Railway Passengers
                </h3>
                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                  Online railway and travel booking portals are frequently targeted by automated scripts and browser auto-clicker extensions that grab high-demand seats within seconds to hoard or resell them at a markup. Genuine passengers are left with sold-out trains or long waitlists even when they log in on time. Traditional defences like CAPTCHAs and IP blocklists frustrate and slow down real travelers, yet modern bots routinely bypass them. Even when a bot looks identical to a normal visitor on paper, <strong>how it moves the mouse, clicks buttons, types passenger details, and rushes through checkout</strong> reveals its automated nature.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="p-5 rounded-2xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-200/80 dark:border-orange-900/40 space-y-2">
                  <div className="p-2 rounded-xl bg-orange-500 text-white w-fit">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Instant Seat Hoarding
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Automated scripts complete multi-step search, passenger entry, and payment flows in seconds—exhausting limited seat quotas before genuine human travelers can finish typing.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-900/40 space-y-2">
                  <div className="p-2 rounded-xl bg-rose-600 text-white w-fit">
                    <Clock className="w-4 h-4" />
                  </div>
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Flawed Traditional Defences
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Static CAPTCHAs annoy and delay legitimate passengers, while simple IP bans and browser flag checks (<code className="font-mono text-[11px]">navigator.webdriver</code>) are easily spoofed by modern scripts.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/40 space-y-2">
                  <div className="p-2 rounded-xl bg-blue-600 text-white w-fit">
                    <Bot className="w-4 h-4" />
                  </div>
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Behaviour Gives Bots Away
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Unlike real humans who naturally move the cursor toward buttons and type with varying pauses, bots teleport clicks, press buttons instantaneously, and follow rigid mechanical timing.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 2. PROPOSED SOLUTION & OBJECTIVES                                */}
          {/* ================================================================ */}
          {activeId === "proposed-solution-objectives" && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-5">
                <div className="space-y-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#f95c19]">
                    Proposed Solution
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                    Watch How Users Interact — Stop Bots Silently Without CAPTCHAs
                  </h3>
                  <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                    Instead of forcing every traveler to solve frustrating image puzzles or relying on browser flags that bots can easily fake, RailSecurix quietly observes <strong>how a user physically interacts</strong> with the booking website. In the background, it looks at cursor movement before each click, how fast a button is pressed and released, and natural typing rhythm. Real passengers book their tickets smoothly with zero extra friction, while automated scripts and browser auto-clickers are detected and blocked before checkout completes.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                    <div className="p-2 rounded-xl bg-orange-500/10 text-[#f95c19] w-fit">
                      <Activity className="w-4 h-4" />
                    </div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Privacy-Safe Silent Telemetry
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Runs silently in the browser and records only numeric timings and cursor movement patterns. It never saves typed text, personal details, or password inputs.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                    <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 w-fit">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Multi-Signal Behaviour Checking
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Combines 5 independent behaviour signals instead of a single strict speed rule, ensuring fast human typists are not falsely flagged while automated click scripts are reliably caught.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                    <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 w-fit">
                      <Lock className="w-4 h-4" />
                    </div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Transparent Admin Control Center
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Gives administrators a live dashboard to enable or disable detection, view every verified manual booking, review exact bot evidence logs, and unban accounts with one click.
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-5">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Project Objectives
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                    Three Core Goals of RailSecurix
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Each objective directly guides how we designed, built, and evaluated the booking portal and detection engine:
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Database className="w-4 h-4 text-[#f95c19]" />
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">Done</span>
                      </div>
                      <h4 className="font-extrabold text-sm">1. Realistic Railway Testbed</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Build a complete railway reservation website with real Indian Railways stations and train routes, 7-day smart caching, Email OTP login, simulated SecurixPay checkout, and downloadable ERS PDF tickets—safely isolated from any live public portal.
                      </p>
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <MousePointerClick className="w-4 h-4 text-blue-600" />
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">Done</span>
                      </div>
                      <h4 className="font-extrabold text-sm">2. Catch Scripts in Real Time</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Detect automated booking scripts and auto-clicker extensions strictly from physical mouse and typing behaviour, stopping bots before payment while keeping normal manual bookings fast and friction-free.
                      </p>
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <BrainCircuit className="w-4 h-4 text-emerald-600" />
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Next Phase</span>
                      </div>
                      <h4 className="font-extrabold text-sm">3. Scale to Stealth Bots with ML</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Use the live telemetry pipeline and Admin monitoring logs to collect labelled human and stealth-bot sessions, then train and benchmark supervised ML models for advanced evasion detection.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 3. SYSTEM ARCHITECTURE                                           */}
          {/* ================================================================ */}
          {activeId === "system-architecture" && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#f95c19]">
                    Visual System Flowchart
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                    End-to-End Architecture &amp; Live Dataflow
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    RailSecurix runs as a unified architecture across local Flask + SQLite and cloud Vercel + Supabase, separating reservation dataflow from real-time behavioural inspection.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" /> Live
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-amber-500" /> Future
                  </span>
                </div>
              </div>

              {/* Row 1: Booking & 7-Day Cache */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black uppercase text-[#0b2144] dark:text-white flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      1. Booking Portal, Backend API &amp; 7-Day RailRadar Cache Flow
                    </span>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Checks local cache first on every train search so repeat queries cost zero external API calls, refreshing from RailRadar only after 7 days.
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">Live</span>
                </div>

                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
                  <div className="flex-1 p-4 rounded-xl bg-[#0b2144] text-white text-center space-y-1">
                    <div className="font-extrabold text-sm">React 18 Frontend</div>
                    <div className="text-[10px] text-orange-300 font-semibold">TypeScript + Vite UI</div>
                    <div className="text-[10px] text-slate-300">Station Search • IST Dates • SecurixPay • ERS PDF</div>
                  </div>
                  <div className="flex flex-col items-center justify-center text-[#f95c19] shrink-0">
                    <span className="text-[9px] font-bold text-slate-500">REST JSON</span>
                    <ArrowRight className="w-5 h-5 hidden lg:block" />
                    <ArrowDown className="w-5 h-5 lg:hidden" />
                    <span className="text-[9px] font-mono text-slate-400">/api/*</span>
                  </div>
                  <div className="flex-1 p-4 rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-500/70 text-center space-y-1">
                    <div className="font-extrabold text-sm">Flask / Vercel API</div>
                    <div className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">Application Layer</div>
                    <div className="text-[10px] text-slate-500">Brevo OTP Auth • Weekday Filter • UTR Check</div>
                  </div>
                  <div className="flex flex-col items-center justify-center text-emerald-600 shrink-0">
                    <span className="text-[9px] font-bold">Cache Hit</span>
                    <ArrowRight className="w-5 h-5 hidden lg:block" />
                    <ArrowDown className="w-5 h-5 lg:hidden" />
                    <span className="text-[9px] text-slate-400">0 API Calls</span>
                  </div>
                  <div className="flex-1 p-4 rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-500/70 text-center space-y-1">
                    <div className="font-extrabold text-sm">SQLite / Supabase</div>
                    <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">13 Core Tables</div>
                    <div className="text-[10px] text-slate-500">Users • Bookings • Route Cache • Audit Logs</div>
                  </div>
                  <div className="flex flex-col items-center justify-center text-[#f95c19] shrink-0">
                    <span className="text-[9px] font-bold">Cache Miss</span>
                    <ArrowRight className="w-5 h-5 hidden lg:block" />
                    <ArrowDown className="w-5 h-5 lg:hidden" />
                    <span className="text-[9px] text-slate-400">Once / 7 Days</span>
                  </div>
                  <div className="flex-1 p-4 rounded-xl bg-[#0b2144] text-white text-center space-y-1">
                    <div className="font-extrabold text-sm">RailRadar API</div>
                    <div className="text-[10px] text-orange-300 font-semibold">External Rail Feed</div>
                    <div className="text-[10px] text-slate-300">8,776 Stations &amp; Live Train Schedules</div>
                  </div>
                </div>
              </div>

              {/* Row 2: Live Bot Detection */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black uppercase text-[#0b2144] dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      2. Real-Time Behavioural Telemetry, Risk Scoring &amp; Admin Sync
                    </span>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Every user click and keystroke timing is batched silently to the backend detector, which gates ticket booking and syncs results to the Admin Panel every 2 seconds.
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">Live</span>
                </div>

                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
                  <div className="flex-1 p-4 rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-500/70 text-center space-y-1">
                    <div className="font-extrabold text-sm">Telemetry Listener</div>
                    <div className="text-[10px] text-[#f95c19] font-semibold">TelemetryContext.tsx</div>
                    <div className="text-[10px] text-slate-500">Captures cursor path, click speed &amp; key deltas</div>
                  </div>
                  <div className="flex flex-col items-center justify-center text-[#f95c19] shrink-0">
                    <span className="text-[9px] font-bold text-slate-500">POST Batch</span>
                    <ArrowRight className="w-5 h-5 hidden lg:block" />
                    <ArrowDown className="w-5 h-5 lg:hidden" />
                    <span className="text-[9px] font-mono text-slate-400">/telemetry/event</span>
                  </div>
                  <div className="flex-1 p-4 rounded-xl bg-[#0b2144] text-white text-center space-y-1">
                    <div className="font-extrabold text-sm">5-Signal Detector</div>
                    <div className="text-[10px] text-orange-300 font-semibold">bot_detector.py / _detector.js</div>
                    <div className="text-[10px] text-slate-300">Scores last 12 clicks &amp; trailing 3–4 click streaks</div>
                  </div>
                  <div className="flex flex-col items-center justify-center text-[#f95c19] shrink-0">
                    <span className="text-[9px] font-bold text-slate-500">Risk Score</span>
                    <ArrowRight className="w-5 h-5 hidden lg:block" />
                    <ArrowDown className="w-5 h-5 lg:hidden" />
                    <span className="text-[9px] text-slate-400">0 – 100</span>
                  </div>
                  <div className="flex-1 p-4 rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-500/70 text-center space-y-1">
                    <div className="font-extrabold text-sm">Gatekeeper + Admin</div>
                    <div className="text-[10px] text-emerald-600 font-semibold">Live 2s Auto-Sync</div>
                    <div className="text-[10px] text-slate-500">Allows humans • Bans bots • Logs evidence</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/80">
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-emerald-700 dark:text-emerald-400">Score &lt; 45 (Low Risk)</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">ALLOW</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Natural cursor movement and human typing cadence. The passenger books directly without interruption, and the ticket appears automatically in Admin <strong>Bookings</strong>.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-amber-700 dark:text-amber-400">Score 45 – 74 (Medium)</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">CHALLENGE</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Elevated speed or a single unusual signal triggers the lightweight <strong>Adaptive Challenge Modal</strong> to confirm human presence without unfairly banning the account.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-rose-700 dark:text-rose-400">Score ≥ 75 (≥ 2 Signals)</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white">AUTO-BAN</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Strong multi-signal bot pattern blocks checkout, clears the session, displays the Ban Modal, saves the reason in audit logs, and lets an Admin review or unban the user.
                    </p>
                  </div>
                </div>
              </div>

              {/* Row 3: Future ML Layer */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black uppercase text-[#0b2144] dark:text-white flex items-center gap-1.5">
                      <BrainCircuit className="w-4 h-4 text-amber-600" />
                      3. Planned Next Extension: Trained Supervised ML Layer
                    </span>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      In the next phase, collected human and stealth-bot session telemetry will train a Random Forest classifier to work alongside our live 5-signal detector.
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Future</span>
                </div>

                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
                  <div className="flex-1 p-3.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-dashed border-amber-400 text-center space-y-0.5">
                    <div className="font-extrabold text-xs">Labelled Session Dataset</div>
                    <div className="text-[10px] text-slate-500">Human + stealth bot runs (disjoint split)</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#f95c19] mx-auto hidden lg:block shrink-0" />
                  <ArrowDown className="w-4 h-4 text-[#f95c19] mx-auto lg:hidden shrink-0" />
                  <div className="flex-1 p-3.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-dashed border-amber-400 text-center space-y-0.5">
                    <div className="font-extrabold text-xs">Random Forest + Ablation</div>
                    <div className="text-[10px] text-slate-500">Evaluates TPR, FPR &amp; signal weights</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#f95c19] mx-auto hidden lg:block shrink-0" />
                  <ArrowDown className="w-4 h-4 text-[#f95c19] mx-auto lg:hidden shrink-0" />
                  <div className="flex-1 p-3.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-dashed border-amber-400 text-center space-y-0.5">
                    <div className="font-extrabold text-xs">Hybrid Rule + ML Gatekeeper</div>
                    <div className="text-[10px] text-slate-500">Detects Bézier-curve &amp; delayed bots</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 4. METHODOLOGY & WORKING                                         */}
          {/* ================================================================ */}
          {activeId === "methodology-working" && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-6">
              <div className="space-y-1.5">
                <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                  5 Behaviour Signals We Measure (No Browser Flag Tricks)
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Every session starts at score <strong>12</strong>. A user is flagged as a bot only if their score reaches <strong>75+</strong> across <strong>at least 2 independent signals</strong> (over 3+ clicks).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#f95c19]">1. Cursor Teleport</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-orange-100 dark:bg-orange-950 text-[#f95c19]">+38</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Clicks that jump 40–60+ px directly onto buttons with almost zero mouse movement before clicking.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-blue-600">2. Synthetic (0,0) Clicks</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400">+28</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Scripted DOM clicks firing at coordinate (0,0). Normal keyboard <strong>Enter</strong> submits are excluded.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-rose-600">3. Instant Click Speed</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400">+22</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Mouse press-to-click completed in <strong>≤ 4 ms</strong> (humans normally take 50–150 ms).
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-purple-600">4. Typing Rhythm</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400">+16–18</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Zero keystrokes during form checkout, or machine-steady typing gaps (std &lt; 12 ms). Passwords are never tracked.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-600">5. Rapid Click Bursts</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">+12</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Back-to-back clicks faster than 900 ms with tiny mouse movement or uniform gaps.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-blue-700 dark:text-blue-400">Mid-Flow Catch</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0b2144] text-white">Trailing</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Also inspects the last 3–4 clicks alone, so logging in manually and starting a bot later is still caught.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-start gap-3">
                <Database className="w-4 h-4 text-[#f95c19] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong>7-Day Smart Caching:</strong> Stations and searched routes are saved locally for 7 days. Repeat searches are <strong>Cache Hits (0 API calls)</strong>; after 7 days a <strong>Cache Miss</strong> refreshes once from RailRadar.
                </p>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 5. CURRENT IMPLEMENTATION & PROGRESS                             */}
          {/* ================================================================ */}
          {activeId === "current-implementation" && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-6">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Built &amp; Working Today
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                  Current Implementation Snapshot
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-sm">1. Train Search &amp; 7-Day Cache</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">Done</span>
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
                    <li><strong>8,776</strong> Indian Railway stations synced &amp; searchable</li>
                    <li>Live RailRadar train routes with weekday filtering</li>
                    <li>7-day IST date carousel, class filter &amp; fare/duration sort</li>
                    <li><strong>5/5</strong> caching tests passing (<code className="font-mono">pytest</code>)</li>
                  </ul>
                </div>

                <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-sm">2. Auth, Payment &amp; E-Ticket</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">Done</span>
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
                    <li>Login, signup &amp; password reset with Brevo Email OTP</li>
                    <li>Simulated <strong>SecurixPay</strong> checkout with 12-digit UTR check</li>
                    <li>PNR status lookup &amp; downloadable <strong>ERS PDF</strong> ticket with QR</li>
                  </ul>
                </div>

                <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-sm">3. Live Bot Detection Engine</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">Done</span>
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
                    <li>Runs in both Python (Flask) and Node.js (Vercel)</li>
                    <li>Catches Selenium teleports, auto-clicker extensions &amp; mid-flow bots</li>
                    <li>Instant ban popup + session block + audit log entry</li>
                    <li><strong>6/6</strong> detection tests passing (<code className="font-mono">pytest</code>)</li>
                  </ul>
                </div>

                <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-sm">4. Admin Panel &amp; Deployment</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">Done</span>
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
                    <li>Clean 3-tab panel: <strong>Detection</strong>, <strong>Bookings</strong>, <strong>Users</strong></li>
                    <li>2-second live auto-sync, detection toggle &amp; one-click Unban</li>
                    <li><strong>13</strong> SQLite tables locally + <strong>11</strong> Vercel APIs + Supabase</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 6. CHALLENGES & FUTURE SCOPE                                     */}
          {/* ================================================================ */}
          {activeId === "challenges-future-scope" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-4">
                <h3 className="text-lg font-black text-[#0b2144] dark:text-white flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#f95c19]" />
                  Challenges We Solved
                </h3>
                <ul className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  <li className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                    <strong className="text-slate-900 dark:text-white block">Stateless Vercel Servers</strong>
                    Used compact rolling telemetry cookies + Supabase so click history and bans persist across requests.
                  </li>
                  <li className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                    <strong className="text-slate-900 dark:text-white block">Preventing False Bans</strong>
                    Excluded keyboard <strong>Enter</strong> submits from (0,0) click checks and required 2+ signals before banning.
                  </li>
                  <li className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                    <strong className="text-slate-900 dark:text-white block">Vercel Limits &amp; Caching</strong>
                    Consolidated APIs to 11 functions (under the 12-function limit) and disabled stale API caching for live sync.
                  </li>
                  <li className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                    <strong className="text-slate-900 dark:text-white block">Dynamic Trains in Supabase</strong>
                    Auto-saved new RailRadar trains &amp; stations before booking insert so database relations never break.
                  </li>
                </ul>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-4">
                <h3 className="text-lg font-black text-[#0b2144] dark:text-white flex items-center gap-2">
                  <Compass className="w-5 h-5 text-blue-600" />
                  Future Scope
                </h3>
                <ul className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  <li className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-800/60">
                    <strong className="text-slate-900 dark:text-white block">Trained ML Classifier</strong>
                    Train Random Forest / Isolation Forest on collected human + bot sessions and run signal ablation tests.
                  </li>
                  <li className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-800/60">
                    <strong className="text-slate-900 dark:text-white block">Stealth Human-Mimicking Bots</strong>
                    Add curve straightness, acceleration profiles, and delay entropy to catch advanced Bézier-mouse scripts.
                  </li>
                  <li className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-800/60">
                    <strong className="text-slate-900 dark:text-white block">Cloud Route Cache (Supabase)</strong>
                    Store Vercel's 7-day route cache in Supabase so it survives serverless cold starts.
                  </li>
                  <li className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-800/60">
                    <strong className="text-slate-900 dark:text-white block">Realtime WebSockets</strong>
                    Replace 2-second Admin polling with instant push updates via Supabase Realtime.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* 7. CONCLUSION & NEXT MILESTONES                                  */}
          {/* ================================================================ */}
          {activeId === "conclusion-next-milestones" && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Conclusion
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#0b2144] dark:text-white">
                  Safer Ticketing Without Hurting Real Passengers
                </h3>
                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                  RailSecurix proves that booking portals can catch automated scripts simply by watching how users move, click, and type — without annoying real passengers with CAPTCHAs. Today we have a working railway booking site with real Indian Railways schedules, 5-signal bot detection, live Admin oversight, and automated tests running on both localhost and Vercel.
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/90 dark:border-slate-800 space-y-4">
                <h3 className="text-lg font-black text-[#0b2144] dark:text-white">
                  Next Milestones
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#f95c19]">Milestone 1</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Next</span>
                    </div>
                    <h4 className="font-extrabold text-sm">Stealth Bot Dataset</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Record labelled human sessions and smarter human-mimicking bot runs.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-blue-600">Milestone 2</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Planned</span>
                    </div>
                    <h4 className="font-extrabold text-sm">ML Training &amp; Metrics</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Train Random Forest on disjoint sessions and measure real TPR, FPR &amp; feature importance.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-purple-600">Milestone 3</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Planned</span>
                    </div>
                    <h4 className="font-extrabold text-sm">Hybrid Live Defence</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Plug the trained ML model into checkout and upgrade cloud caching &amp; live sync.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Quick Section Shift Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
            >
              &larr; Back to Train Reservation
            </Link>

            <div className="flex items-center gap-2">
              {prevSection && (
                <button
                  type="button"
                  onClick={() => navigate(`/about/${prevSection.id}`)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2 transition cursor-pointer shadow-2xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{prevSection.shortName}</span>
                </button>
              )}
              {nextSection && (
                <button
                  type="button"
                  onClick={() => navigate(`/about/${nextSection.id}`)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0b2144] hover:bg-[#122e57] text-white flex items-center gap-2 transition shadow-sm cursor-pointer"
                >
                  <span>Next: {nextSection.shortName}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default About;
