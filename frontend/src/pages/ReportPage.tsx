import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Clock3,
  Crosshair,
  MapPin,
  OctagonX,
  RefreshCw,
  Upload,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { WayoraMap } from "../components/WayoraMap";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import { cloudCreateBarrier, supabaseConfigured } from "../lib/supabase";

const CATEGORIES = [
  { id: "broken_elevator", label: "Broken / Out-of-Service Elevator" },
  { id: "blocked_footpath", label: "Blocked Footpath or Scaffolding" },
  { id: "missing_curb_cut", label: "Missing / Damaged Curb Cut or Ramp" },
  { id: "steep_temporary_ramp", label: "Unsafe Steep Temporary Ramp" },
  { id: "construction", label: "Active Construction Diversion" },
  { id: "loud_crowd_hazard", label: "High Crowd / Acoustic Hazard (>75 dB)" },
  { id: "poor_lighting", label: "Dark / Glare Lighting Hazard" },
  { id: "closed_entrance", label: "Locked Accessible Entrance" },
];

export function ReportPage() {
  const [searchParams] = useSearchParams();
  const {
    corridors,
    corridorId,
    nodes,
    edges,
    barriers,
    refreshAll,
    isOffline,
    offlineBarrierQueue,
    enqueueOfflineBarrier,
    syncOfflineBarriers,
    userLocation,
    enableLiveLocation,
    syncBarriersNow,
  } = useWayora();

  const [showResolvedOnMap, setShowResolvedOnMap] = useState(true);

  const activeCorridor = corridors.find((c) => c.id === corridorId) || corridors[0];

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("blocked_footpath");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("high");
  const [isTemporary, setIsTemporary] = useState(true);
  const [anonymous, setAnonymous] = useState(true);
  const [linkedNodeId, setLinkedNodeId] = useState<string>(searchParams.get("node") || "");
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(() => {
    const pLat = Number(searchParams.get("lat"));
    const pLng = Number(searchParams.get("lng"));
    if (!Number.isNaN(pLat) && !Number.isNaN(pLng) && pLat !== 0) {
      return { lat: pLat, lng: pLng };
    }
    return { lat: 12.9765, lng: 77.5955 };
  });

  useEffect(() => {
    if (activeCorridor && !searchParams.get("lat")) {
      setCoords({ lat: activeCorridor.center[1], lng: activeCorridor.center[0] });
    }
  }, [activeCorridor?.id]);

  const [uploadedImg, setUploadedImg] = useState<{
    image_path: string;
    image_analysis: Record<string, any>;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setUploading(true);
    setErrorMsg(null);
    try {
      const res = await api.uploadBarrierImage(file, category);
      setUploadedImg(res);
    } catch (err: any) {
      setErrorMsg(err?.message || "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (title.trim().length < 3) {
      setErrorMsg("Please enter a concise barrier title (at least 3 characters).");
      return;
    }
    if (description.trim().length < 5) {
      setErrorMsg("Please describe the obstacle and remaining clear width or detour.");
      return;
    }

    const payload = {
      corridor: corridorId,
      node_id: linkedNodeId || null,
      edge_id: null,
      title: title.trim(),
      category,
      description: description.trim(),
      lat: coords.lat,
      lng: coords.lng,
      is_temporary: isTemporary,
      severity,
      anonymous,
      image_path: uploadedImg?.image_path || null,
      image_analysis: uploadedImg?.image_analysis || null,
    };

    if (isOffline) {
      enqueueOfflineBarrier(payload);
      setFeedback("Offline detected: report saved to local queue and ready to sync when online.");
      setTitle("");
      setDescription("");
      return;
    }

    setSubmitting(true);
    try {
      await api.createBarrier(payload);
      await refreshAll();
      setFeedback("Barrier logged and active in routing & Temporary Accessibility Memory.");
      if (supabaseConfigured) {
        const cloud = await cloudCreateBarrier(
          {
            title: payload.title,
            category: payload.category,
            severity: severity as "low" | "medium" | "high",
            description: payload.description,
            lat: payload.lat,
            lng: payload.lng,
          },
          photoFile
        );
        setFeedback(
          cloud.ok
            ? "Barrier logged and saved to your account."
            : `Barrier logged on this device. ${cloud.message}`
        );
      }
      setTitle("");
      setDescription("");
      setUploadedImg(null);
      setPhotoFile(null);
    } catch (err: any) {
      enqueueOfflineBarrier(payload);
      setFeedback("Network unavailable — saved safely in offline queue.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAction = async (id: string, action: "confirm" | "resolve") => {
    await api.verifyBarrier(id, action);
    await refreshAll();
  };

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="ivory-rail" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD8CA] pb-5">
          <div>
            <p className="text-xs font-mono-num uppercase tracking-wider text-[#2D6A4F]">
              Evidence-Backed Reporting &amp; Temporary Accessibility Memory
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#143326]">
              Report an Accessibility Barrier
            </h1>
            <p className="mt-1 text-sm text-[#4F6258]">
              Click anywhere on the map to pin coordinates, attach photo evidence, or verify/clear existing reports.
            </p>
          </div>
          {offlineBarrierQueue.length > 0 && (
            <button
              type="button"
              onClick={() => syncOfflineBarriers()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A86B] px-4 py-2 text-xs font-semibold text-[#0E1612]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync {offlineBarrierQueue.length} Queued Report(s)
            </button>
          )}
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form + Map Coordinate Picker */}
          <div className="lg:col-span-6 space-y-4">
            <div className="h-72 rounded-2xl overflow-hidden border border-[#DFD8CA]">
              <WayoraMap
                center={activeCorridor?.center || [77.5998, 12.9766]}
                zoom={15.2}
                theme="ivory"
                nodes={nodes}
                edges={edges}
                barriers={barriers}
                userLocation={userLocation}
                layers={{ showResolvedBarriers: showResolvedOnMap }}
                onMapClickCoords={(c) => setCoords(c)}
                pickedCoords={coords}
                heightClass="h-full"
              />
            </div>

            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-mono-num text-[#143326]">
                  <MapPin className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  Pin: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (userLocation) {
                        setCoords({ lat: userLocation.lat, lng: userLocation.lng });
                      } else {
                        enableLiveLocation();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2D6A4F]/40 bg-[#E4F2EA] px-2.5 py-1 text-[11px] font-medium text-[#143326]"
                  >
                    <Crosshair className="h-3 w-3" />
                    {userLocation ? "Use My GPS Pin" : "Locate GPS"}
                  </button>
                  <select
                    aria-label="Link to nearest node"
                    value={linkedNodeId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setLinkedNodeId(id);
                      const n = nodes.find((x) => x.id === id);
                      if (n) setCoords({ lat: n.lat, lng: n.lng });
                    }}
                    className="rounded-lg border border-[#CFC7B7] bg-[#F7F4EC] px-2.5 py-1 text-xs"
                  >
                    <option value="">Optional: Link to nearest node…</option>
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="block text-xs font-medium text-[#35443C]">
                Barrier Title
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. North Ramp blocked by delivery pallet"
                  className="mt-1 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-[#35443C]">
                  Category
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3 py-2 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-[#35443C]">
                  Severity
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3 py-2 text-xs"
                  >
                    <option value="critical">Critical (Blocks Passage)</option>
                    <option value="high">High</option>
                    <option value="medium">Medium (Caution / Narrow)</option>
                    <option value="low">Low</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-medium text-[#35443C]">
                Description &amp; Impact
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="State clear width remaining, alternative side access, or estimated repair notice."
                  className="mt-1 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] p-3 text-xs"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex items-center gap-2 rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3">
                  <input
                    type="checkbox"
                    checked={isTemporary}
                    onChange={(e) => setIsTemporary(e.target.checked)}
                    className="h-4 w-4 accent-[#143326]"
                  />
                  <span>Temporary Obstacle (Auto-expires in 72h unless re-verified)</span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3">
                  <input
                    type="checkbox"
                    checked={anonymous}
                    onChange={(e) => setAnonymous(e.target.checked)}
                    className="h-4 w-4 accent-[#143326]"
                  />
                  <span>Submit Anonymously (Privacy Protected)</span>
                </label>
              </div>

              {/* Image Evidence Upload */}
              <div className="rounded-xl border border-dashed border-[#2D6A4F]/40 bg-[#F7F4EC] p-3.5 text-xs">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="inline-flex items-center gap-2 font-medium text-[#143326]">
                    <Camera className="h-4 w-4 text-[#2D6A4F]" />
                    {uploading ? "Inspecting image…" : "Attach Photo Evidence (PNG/JPG)"}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#143326] px-2.5 py-1 text-[11px] text-[#F7F4EC]">
                    <Upload className="h-3 w-3" /> Choose File
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
                {uploadedImg && (
                  <div className="mt-2.5 rounded-lg bg-[#E4F2EA] p-2 text-[11px] text-[#143326]">
                    Uploaded ({uploadedImg.image_analysis.dimensions}) · Grade:{" "}
                    <strong>{uploadedImg.image_analysis.clarity_grade}</strong> ·{" "}
                    {uploadedImg.image_analysis.note}
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-[#B4433C]/40 bg-[#FCEBE9] p-3 text-xs text-[#7D211C]">
                  {errorMsg}
                </div>
              )}
              {feedback && (
                <div className="rounded-xl border border-[#2D6A4F]/40 bg-[#E4F2EA] p-3 text-xs text-[#143326]">
                  {feedback}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#143326] py-2.5 text-xs font-semibold text-[#F7F4EC] hover:bg-[#1B4332] disabled:opacity-50"
              >
                {submitting ? "Submitting Report…" : "Submit Barrier Evidence"}
              </button>
            </form>
          </div>

          {/* Active & Resolved Barrier Timeline (Temporary Accessibility Memory) */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#143326]">
                Corridor Reports &amp; Verification Memory ({barriers.length})
              </h2>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-[#35443C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showResolvedOnMap}
                    onChange={(e) => setShowResolvedOnMap(e.target.checked)}
                    className="accent-[#143326]"
                  />
                  Show cleared on map
                </label>
                <button
                  type="button"
                  onClick={() => syncBarriersNow()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CFC7B7] bg-[#EFEAE0] px-2.5 py-1 text-xs font-medium text-[#143326]"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {barriers.map((b) => (
                <article
                  key={b.id}
                  className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/70 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#143326]">{b.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <StatusBadge state={b.severity} />
                        <StatusBadge state={b.resolution_status} />
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#4F6258]">
                          <Clock3 className="h-3 w-3" />
                          {b.is_temporary ? "Temporary" : "Permanent"}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs text-[#35443C]">
                      {b.verification_count} confirmations
                    </span>
                  </div>

                  <p className="text-xs text-[#35443C]">{b.description}</p>

                  {b.image_path && (
                    <img
                      src={b.image_path}
                      alt={`Evidence photo for ${b.title}`}
                      className="h-32 w-full rounded-xl object-cover border border-[#DFD8CA]"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD8CA] pt-2.5 text-xs">
                    <span className="text-[11px] text-[#4F6258]">
                      Evidence: {b.evidence_status.replace(/_/g, " ")} ·{" "}
                      {b.anonymous ? "Anonymous" : "Verified Member"} ·{" "}
                      {new Date(b.reported_at).toLocaleString()}
                    </span>
                    {b.resolution_status !== "resolved" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleVerifyAction(b.id, "confirm")}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#143326]/25 bg-[#F7F4EC] px-2.5 py-1 text-[11px] font-medium text-[#143326] hover:bg-[#143326] hover:text-[#F7F4EC]"
                        >
                          <AlertOctagon className="h-3 w-3" />
                          Confirm Still Present
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyAction(b.id, "resolve")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2D6A4F] px-2.5 py-1 text-[11px] font-medium text-[#F7F4EC]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark Resolved
                        </button>
                      </div>
                    )}
                    {b.resolution_status === "resolved" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2D6A4F]">
                        <OctagonX className="h-3 w-3" /> Cleared from routing penalties
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
