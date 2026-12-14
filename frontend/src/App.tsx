import { Suspense, lazy } from "react";
import { MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { GlobalAccessibilityChrome } from "./components/GlobalVoiceDrawer";
import { WayoraProvider, useWayora } from "./context/WayoraContext";

// Route-level code splitting keeps MapLibre and heavy page logic out of the
// initial bundle, so the landing and onboarding screens load fast.
import { LandingPage } from "./pages/LandingPage";
import { OnboardingPage } from "./pages/OnboardingPage";

const WorkspacePage = lazy(() => import("./pages/WorkspacePage").then((m) => ({ default: m.WorkspacePage })));
const ComparePage = lazy(() => import("./pages/ComparePage").then((m) => ({ default: m.ComparePage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const ReportPage = lazy(() => import("./pages/ReportPage").then((m) => ({ default: m.ReportPage })));
const ExplorerPage = lazy(() => import("./pages/ExplorerPage").then((m) => ({ default: m.ExplorerPage })));
const ReversePage = lazy(() => import("./pages/ReversePage").then((m) => ({ default: m.ReversePage })));
const DependenciesPage = lazy(() =>
  import("./pages/DependenciesPage").then((m) => ({ default: m.DependenciesPage }))
);
const AuthorityPage = lazy(() => import("./pages/AuthorityPage").then((m) => ({ default: m.AuthorityPage })));
const TwinPage = lazy(() => import("./pages/TwinPage").then((m) => ({ default: m.TwinPage })));
const CommunicationPage = lazy(() =>
  import("./pages/CommunicationPage").then((m) => ({ default: m.CommunicationPage }))
);
const AccessibilityCenterPage = lazy(() =>
  import("./pages/AccessibilityCenterPage").then((m) => ({ default: m.AccessibilityCenterPage }))
);
const VoiceAssistantPage = lazy(() =>
  import("./pages/VoiceAssistantPage").then((m) => ({ default: m.VoiceAssistantPage }))
);
const NavigatePage = lazy(() =>
  import("./pages/NavigatePage").then((m) => ({ default: m.NavigatePage }))
);

function PageLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#101A16] px-4 text-[#E9E5D9]">
      <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
        <span className="h-9 w-9 animate-spin rounded-full border-2 border-[#C5A46D]/30 border-t-[#C5A46D]" />
        <span className="text-xs font-mono-num uppercase tracking-widest text-[#A5B0A8]">
          Loading WAYORA…
        </span>
      </div>
    </div>
  );
}

function WayoraAppShell() {
  const { accessibilityPrefs } = useWayora();
  return (
    <MotionConfig reducedMotion={accessibilityPrefs.reduced_motion ? "always" : "user"}>
      <BrowserRouter>
        <Suspense fallback={<PageLoadingFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/workspace" element={<WorkspacePage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/report" element={<ReportPage />} />
            <Route path="/explorer" element={<ExplorerPage />} />
            <Route path="/reverse" element={<ReversePage />} />
            <Route path="/dependencies" element={<DependenciesPage />} />
            <Route path="/authority" element={<AuthorityPage />} />
            <Route path="/twin" element={<TwinPage />} />
            <Route path="/communication" element={<CommunicationPage />} />
            <Route path="/accessibility" element={<AccessibilityCenterPage />} />
            <Route path="/voice" element={<VoiceAssistantPage />} />
            <Route path="/navigate" element={<NavigatePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <GlobalAccessibilityChrome />
      </BrowserRouter>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <WayoraProvider>
      <WayoraAppShell />
    </WayoraProvider>
  );
}
