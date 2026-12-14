import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FlaskConical,
  HelpCircle,
  OctagonX,
  ShieldCheck,
} from "lucide-react";

interface StatusBadgeProps {
  state: string;
  label?: string;
  dark?: boolean;
}

export function StatusBadge({ state, label, dark = false }: StatusBadgeProps) {
  const normalized = state.toLowerCase();

  let Icon = HelpCircle;
  let text = label || state.replace(/_/g, " ");
  let classes = dark
    ? "border-[#283D32] bg-[#1C2C24] text-[#D7D2C5]"
    : "border-[#D8D1C2] bg-[#EFEAE0] text-[#35443C]";

  if (normalized === "verified" || normalized === "compatible" || normalized === "usable" || normalized === "operational" || normalized === "resolved") {
    Icon = normalized === "verified" ? ShieldCheck : CheckCircle2;
    classes = dark
      ? "border-[#40916C]/50 bg-[#1B4332]/70 text-[#8CE0B4]"
      : "border-[#2D6A4F]/30 bg-[#E4F2EA] text-[#143326]";
  } else if (
    normalized === "community_reported" ||
    normalized === "caution" ||
    normalized === "degraded" ||
    normalized === "conflicting" ||
    normalized === "stale" ||
    normalized === "reported" ||
    normalized === "scheduled" ||
    normalized === "in_repair"
  ) {
    Icon = normalized === "stale" ? Clock3 : AlertTriangle;
    classes = dark
      ? "border-[#C8A86B]/50 bg-[#3B2E18]/65 text-[#EAD2A2]"
      : "border-[#B47B2B]/35 bg-[#FBF2E1] text-[#6B440E]";
  } else if (normalized === "blocked" || normalized === "out_of_service" || normalized === "incompatible" || normalized === "critical") {
    Icon = OctagonX;
    classes = dark
      ? "border-[#E06D65]/50 bg-[#431B1A]/75 text-[#F6B4AF]"
      : "border-[#B4433C]/35 bg-[#FCEBE9] text-[#7D211C]";
  } else if (normalized === "simulated_twin" || normalized === "simulated") {
    Icon = FlaskConical;
    classes = dark
      ? "border-dashed border-[#C8A86B]/70 bg-[#2E2616]/80 text-[#E5C98B]"
      : "border-dashed border-[#8A6D3B]/60 bg-[#F7EFE0] text-[#5F471C]";
  } else if (normalized === "unknown") {
    Icon = HelpCircle;
    classes = dark
      ? "border-dashed border-[#7F8D85]/50 bg-[#1C2520] text-[#B8C2BC]"
      : "border-dashed border-[#6B7280]/45 bg-[#F2F1ED] text-[#414944]";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tracking-normal capitalize ${classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
