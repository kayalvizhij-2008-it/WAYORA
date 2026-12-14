import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import {
  Accessibility,
  Activity,
  AlertOctagon,
  Compass,
  Contrast,
  Database,
  GitBranch,
  Home,
  Layers,
  LogIn,
  LogOut,
  Menu,
  MessageSquareHeart,
  Mic,
  RotateCcw,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Type,
  UserCheck,
  WifiOff,
  X,
} from "lucide-react";
import { useWayora } from "../context/WayoraContext";
import { supabaseConfigured } from "../lib/supabase";

export const WAYORA_NAV_ITEMS = [
  { to: "/", label: "Overview", icon: Home, group: "journey" },
  { to: "/workspace", label: "India & Journey Map", icon: Compass, group: "journey" },
  { to: "/compare", label: "Route Compare", icon: Scale, group: "journey" },
  { to: "/dependencies", label: "Dependency Graph", icon: GitBranch, group: "journey" },
  { to: "/reverse", label: "Reverse Access", icon: RotateCcw, group: "journey" },
  { to: "/voice", label: "Voice Assistant", icon: Mic, group: "assist" },
  { to: "/accessibility", label: "Accessibility Center", icon: Accessibility, group: "assist" },
  { to: "/onboarding", label: "Access DNA Setup", icon: SlidersHorizontal, group: "profile" },
  { to: "/profile", label: "DNA Profile", icon: UserCheck, group: "profile" },
  { to: "/communication", label: "Communication", icon: MessageSquareHeart, group: "profile" },
  { to: "/report", label: "Barrier Report", icon: AlertOctagon, group: "intel" },
  { to: "/explorer", label: "Infra Explorer", icon: Database, group: "intel" },
  { to: "/twin", label: "Digital Twin", icon: Layers, group: "intel" },
  { to: "/authority", label: "Authority Intel", icon: ShieldAlert, group: "intel" },
];

export function WayoraLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#173D30" />
      <path
        d="M14 44 C22 44, 24 20, 32 20 C40 20, 42 44, 50 44"
        stroke="#C5A46D"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <circle cx="14" cy="44" r="4" fill="#E9E5D9" />
      <circle cx="32" cy="20" r="4" fill="#74C69D" />
      <circle cx="50" cy="44" r="4" fill="#C5A46D" />
    </svg>
  );
}

interface SpatialNavRailProps {
  variant?: "floating-dark" | "ivory-rail";
}

export function SpatialNavRail({ variant = "floating-dark" }: SpatialNavRailProps) {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "register">("signin");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("en");
  const [email, setEmail] = useState(supabaseConfigured ? "" : "authority@wayora.in");
  const [password, setPassword] = useState(supabaseConfigured ? "" : "wayora-authority");
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const {
    highContrast,
    setHighContrast,
    largeText,
    setLargeText,
    isOffline,
    offlineBarrierQueue,
    activeProfile,
    authSession,
    loginAccount,
    registerAccount,
    logoutAccount,
  } = useWayora();

  const isDark = variant === "floating-dark";
  const railSurface = isDark
    ? "bg-[#101A16]/94 text-[#E9E5D9] border-white/12"
    : "bg-[#E9E5D9]/95 text-[#173D30] border-[#D2CCB8]";

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthErr(null);
    try {
      if (authMode === "register") {
        if (name.trim().length < 2) throw new Error("Please enter your name.");
        if (password.length < 6) throw new Error("Use a password of at least 6 characters.");
        await registerAccount(name.trim(), email.trim(), password, language);
      } else {
        await loginAccount(email.trim(), password);
      }
      setAuthModalOpen(false);
    } catch (err: any) {
      setAuthErr(err?.message || "Sign-in failed");
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <>
      {/* Desktop Floating Spatial Rail */}
      <aside
        aria-label="WAYORA Primary Navigation"
        className={`hidden md:flex fixed left-3 top-3 bottom-3 z-40 flex-col justify-between rounded-2xl border backdrop-blur-md transition-[width] duration-200 ${railSurface} ${
          expanded ? "w-56" : "w-14"
        }`}
      >
        <div className="flex flex-col gap-1 p-2 overflow-y-auto">
          <div className="flex items-center justify-between px-1 py-1.5 mb-1">
            <Link to="/" className="flex items-center gap-2.5 min-w-0" aria-label="WAYORA Home">
              <WayoraLogoMark size={28} />
              {expanded && (
                <span className="font-display text-sm font-semibold tracking-tight truncate">
                  WAYORA
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? "Collapse navigation rail" : "Expand navigation rail"}
              className={`rounded-lg p-1 text-xs opacity-75 hover:opacity-100 ${
                expanded ? "ml-1" : "sr-only focus:not-sr-only"
              }`}
            >
              {expanded ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand navigation rail labels"
              title="Expand menu"
              className="mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-current/15 text-xs opacity-80 hover:opacity-100"
            >
              <Menu className="h-4 w-4" strokeWidth={1.6} />
            </button>
          )}

          <nav className="flex flex-col gap-0.5">
            {WAYORA_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? isDark
                          ? "bg-[#173D30] text-[#E9E5D9] border border-[#C5A46D]/60"
                          : "bg-[#173D30] text-[#E9E5D9]"
                        : isDark
                          ? "text-[#A5B0A8] hover:bg-[#172821] hover:text-[#E9E5D9]"
                          : "text-[#364940] hover:bg-[#DDD7C5] hover:text-[#173D30]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                  {expanded && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Accessibility, Auth & Connectivity Controls */}
        <div className="flex flex-col gap-1 border-t border-current/10 p-2">
          {(isOffline || offlineBarrierQueue.length > 0) && (
            <div
              className="flex items-center gap-2 rounded-lg bg-[#431B1A]/85 px-2 py-1.5 text-[11px] text-[#F6B4AF]"
              title="Offline mode or queued reports"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              {expanded && (
                <span className="truncate">
                  {isOffline ? "Offline" : `${offlineBarrierQueue.length} queued`}
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setHighContrast(!highContrast)}
            aria-pressed={highContrast}
            title="Toggle High Contrast"
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-current/10"
          >
            <Contrast className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            {expanded && <span>{highContrast ? "Contrast: High" : "Contrast: Standard"}</span>}
          </button>

          <button
            type="button"
            onClick={() => setLargeText(!largeText)}
            aria-pressed={largeText}
            title="Toggle Large Typography"
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-current/10"
          >
            <Type className="h-4 w-4 shrink-0" strokeWidth={1.6} />
            {expanded && <span>{largeText ? "Text: Large" : "Text: Standard"}</span>}
          </button>

          {authSession.authenticated ? (
            <button
              type="button"
              onClick={() => logoutAccount()}
              title={`Signed in: ${authSession.name} (${authSession.role})`}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#74C69D] hover:bg-current/10"
            >
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.6} />
              {expanded && <span className="truncate">{authSession.role} · Sign Out</span>}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              title="Account & Authority Session Sign In"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-current/10"
            >
              <LogIn className="h-4 w-4 shrink-0" strokeWidth={1.6} />
              {expanded && <span>Role Sign In</span>}
            </button>
          )}

          {expanded && (
            <div className="mt-1 rounded-lg border border-current/10 px-2.5 py-1.5 text-[11px] opacity-85">
              <div className="flex items-center gap-1.5 font-medium">
                <Activity className="h-3 w-3 text-[#C5A46D]" />
                <span className="truncate">{activeProfile.persona_label}</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Compact Header + Drawer */}
      <div
        className={`md:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between border-b px-4 py-2.5 backdrop-blur-md ${railSurface}`}
      >
        <Link to="/" className="flex items-center gap-2">
          <WayoraLogoMark size={26} />
          <span className="font-display text-sm font-semibold">WAYORA</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/accessibility"
            aria-label="Accessibility Center"
            className="rounded-lg border border-current/20 p-1.5"
          >
            <Accessibility className="h-4 w-4" />
          </Link>
          <Link
            to="/workspace"
            className="rounded-lg bg-[#28664A] px-2.5 py-1 text-xs font-medium text-[#E9E5D9]"
          >
            India Map
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="rounded-lg border border-current/20 p-1.5"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#101A16]/96 text-[#E9E5D9] p-5 overflow-y-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <WayoraLogoMark size={28} />
              <span className="font-display font-semibold">WAYORA Spatial Modules</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg border border-white/20 p-2"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="grid grid-cols-1 gap-1.5">
            {WAYORA_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                      isActive ? "bg-[#173D30] border border-[#C5A46D]/60" : "bg-[#14221C]"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 text-[#C5A46D]" strokeWidth={1.6} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
          <div className="mt-5 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setAuthModalOpen(true);
              }}
              className="w-full rounded-xl bg-[#C5A46D] py-2.5 text-xs font-semibold text-[#101A16]"
            >
              {authSession.authenticated ? `${authSession.name} (${authSession.role})` : "Sign In / Switch Role"}
            </button>
          </div>
        </div>
      )}

      {/* Compact Auth & Role Session Dialog */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="WAYORA Account Session"
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#101A16] p-6 text-[#E9E5D9] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono-num uppercase text-[#C5A46D]">
                  {supabaseConfigured ? "Secure cloud session" : "Session Authentication"}
                </p>
                <h2 className="font-display text-lg font-semibold">
                  {authMode === "register" ? "Create your WAYORA account" : "Sign in to WAYORA"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded-lg p-1 text-[#A5B0A8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {supabaseConfigured ? (
              <p className="rounded-xl border border-white/10 bg-[#14221C] p-3 text-[11px] text-[#A5B0A8]">
                Your account keeps your barrier reports and photos with you. Only you can change your own
                records.
              </p>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#14221C] p-3 text-[11px] text-[#A5B0A8] space-y-1">
                <div className="font-semibold text-[#E9E5D9]">Quick Demo Accounts:</div>
                <div>Authority: <code>authority@wayora.in</code> / <code>wayora-authority</code></div>
                <div>Caregiver: <code>caregiver@wayora.in</code> / <code>wayora-caregiver</code></div>
                <div>Traveler: <code>traveler@wayora.in</code> / <code>wayora-traveler</code></div>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-3 text-xs">
              {authMode === "register" && (
                <>
                  <label className="block">
                    Your name
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#14221C] px-3 py-2 text-[#E9E5D9]"
                    />
                  </label>
                  <label className="block">
                    Preferred language
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#14221C] px-3 py-2 text-[#E9E5D9]"
                    >
                      <option value="en">English</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                      <option value="ta">தமிழ் (Tamil)</option>
                      <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    </select>
                  </label>
                </>
              )}
              <label className="block">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#14221C] px-3 py-2 text-[#E9E5D9]"
                />
              </label>
              <label className="block">
                Password
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#14221C] px-3 py-2 text-[#E9E5D9]"
                />
              </label>
              {authErr && (
                <div className="rounded-lg bg-[#431B1A] p-2.5 text-[#F6B4AF]">{authErr}</div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-[#C5A46D] py-2.5 font-semibold text-[#101A16] hover:bg-[#D5B67E] disabled:opacity-60"
              >
                {authBusy
                  ? "Please wait…"
                  : authMode === "register"
                    ? "Create account"
                    : "Sign In"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthErr(null);
                  setAuthMode((m) => (m === "signin" ? "register" : "signin"));
                }}
                className="w-full rounded-xl border border-white/15 py-2 text-[11px] text-[#C9D3CC] hover:bg-white/5"
              >
                {authMode === "register"
                  ? "I already have an account"
                  : "New here? Create an account"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
