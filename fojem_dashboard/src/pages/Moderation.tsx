import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ShieldAlert, Gavel } from "lucide-react";
import { useApi } from "../lib/useApi";
import { apiFetch, ApiError } from "../lib/api";
import type { Paginated, SosAlert, Dispute } from "../types/api";
import { Card, CardHeader } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { FilterChips } from "../components/ui/FilterChips";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Skeleton } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Pagination } from "../components/ui/Pagination";
import { Modal } from "../components/ui/Modal";
import { formatDateTime, cn } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";
import { useSosWatch } from "../store/useSosWatch";
import { SosAlertDetail } from "../components/sos/SosAlertDetail";

const SOS_STATUS_LABEL = { open: "Ouverte", in_progress: "Prise en charge", resolved: "Résolue" } as const;
const SOS_STATUS_TONE = { open: "danger", in_progress: "warning", resolved: "success" } as const;

const DISPUTE_STATUS_LABEL: Record<string, string> = {
  open: "Ouvert",
  investigating: "En instruction",
  resolved: "Résolu",
  dismissed: "Classé sans suite",
};
const DISPUTE_STATUS_TONE = { open: "warning", investigating: "primary", resolved: "success", dismissed: "neutral" } as const;

const TEXTAREA =
  "w-full h-24 px-3.5 py-2.5 rounded-sm border border-line text-sm outline-none transition-colors hover:border-line-strong focus:border-primary focus:ring-2 focus:ring-primary/15 mb-3";

function SosSection() {
  const canEdit = useAuthStore((s) => s.hasPermission("sos_alerts", "edit"));
  const refreshWatch = useSosWatch((s) => s.refresh);
  const openCount = useSosWatch((s) => s.openCount);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<SosAlert | null>(null);
  // Lien direct depuis la carte : /moderation?alerte=<id> ouvre la fiche.
  const [params, setParams] = useSearchParams();
  const linkedId = params.get("alerte");
  const [target, setTarget] = useState<SosAlert | null>(null);
  const [notes, setNotes] = useState("");
  const [nextStatus, setNextStatus] = useState<"in_progress" | "resolved">("in_progress");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<SosAlert>>(
    "/admin/sos-alerts",
    { query: { status: status || undefined, page } },
    // Recharge aussi quand la surveillance voit arriver une alerte.
    [status, page, openCount],
  );

  // Fiche ouverte : celle choisie dans la liste, sinon celle du lien. Une
  // alerte du lien absente de cette page s'affiche sans les boutons d'action.
  const linked = linkedId ? (data?.data.find((a) => a.id === linkedId) ?? null) : null;
  const viewing = picked ?? linked;
  const linkedOnlyId = !picked && linkedId && data && !linked ? linkedId : null;
  const setViewing = (a: SosAlert | null) => {
    setPicked(a);
    if (!a && linkedId) setParams({}, { replace: true });
  };

  function askStatus(a: SosAlert) {
    setNextStatus(a.status === "open" ? "in_progress" : "resolved");
    setTarget(a);
  }

  async function confirm() {
    if (!target) return;
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/admin/sos-alerts/${target.id}`, {
        method: "PATCH",
        body: { status: nextStatus, ...(notes.trim() ? { resolution_notes: notes.trim() } : {}) },
      });
      setTarget(null);
      setViewing(null);
      setNotes("");
      reload();
      void refreshWatch();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Alertes SOS"
        description="Un passager ou un chauffeur a demandé de l’aide. Appelez-le, prenez l’alerte en charge, puis marquez-la résolue."
      />
      <div className="px-5 py-4 border-b border-line">
        <FilterChips
          label="Statut de l'alerte"
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
          options={[
            { id: "", label: "Toutes" },
            { id: "open", label: "Ouvertes" },
            { id: "in_progress", label: "Prises en charge" },
            { id: "resolved", label: "Résolues" },
          ]}
        />
      </div>

      {loading && !data ? (
        <div className="p-4 flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-sm" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState icon={ShieldAlert} title="Aucune alerte SOS" description="Aucune alerte ne correspond à ce filtre." />
      ) : (
        <div className="flex flex-col">
          {data.data.map((a) => (
            <div
              key={a.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-line last:border-0",
                a.status === "open" && "bg-danger-surface/50",
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                {a.status === "open" && <span className="w-2 h-2 rounded-full bg-danger shrink-0 motion-safe:animate-pulse" aria-hidden="true" />}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink-primary">
                    {a.user?.full_name ?? "Utilisateur inconnu"}{" "}
                    <span className="text-ink-muted font-normal">· {a.role === "driver" ? "chauffeur" : "passager"}</span>
                  </div>
                  <div className="text-xs text-ink-muted truncate">
                    {formatDateTime(a.triggered_at)}
                    {a.trip && ` · ${a.trip.origin_name ?? "?"} → ${a.trip.destination_name ?? "?"}`}
                    {a.trip?.vehicle && ` · ${a.trip.vehicle.plate_number}`}
                    {` · ${a.recordings.length} enregistrement${a.recordings.length > 1 ? "s" : ""}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {a.ended_at ? <Badge tone="success">En sécurité</Badge> : <Badge tone="danger">Danger en cours</Badge>}
                <Badge tone={SOS_STATUS_TONE[a.status]}>{SOS_STATUS_LABEL[a.status]}</Badge>
                <Button variant={a.status === "open" ? "danger" : "secondary"} size="sm" onClick={() => setViewing(a)}>
                  Voir la fiche
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {data && (
        <div className="px-5 pb-4">
          <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
        </div>
      )}

      <Modal open={!!linkedOnlyId} onClose={() => setViewing(null)} title="Alerte SOS" size="lg">
        {linkedOnlyId && <SosAlertDetail alertId={linkedOnlyId} />}
      </Modal>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title="Alerte SOS" size="lg">
        {viewing && (
          <>
            <SosAlertDetail alertId={viewing.id} />
            {canEdit && viewing.status !== "resolved" && (
              <div className="flex justify-end mt-4">
                <Button onClick={() => askStatus(viewing)}>
                  {viewing.status === "open" ? "Prendre en charge" : "Marquer comme résolue"}
                </Button>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={nextStatus === "in_progress" ? "Prendre l’alerte en charge" : "Marquer l’alerte comme résolue"}
      >
        <label htmlFor="sos-notes" className="block text-sm font-medium text-ink-primary mb-1.5">
          Notes <span className="text-ink-muted font-normal">(facultatif)</span>
        </label>
        <textarea
          id="sos-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={nextStatus === "in_progress" ? "Ex. : passager rappelé, contact d’urgence prévenu" : "Ex. : la personne est en sécurité"}
          className={TEXTAREA}
        />
        {actionError && (
          <div role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2 mb-3">
            {actionError}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>
            Annuler
          </Button>
          <Button onClick={confirm} disabled={busy}>
            Confirmer
          </Button>
        </div>
      </Modal>
    </Card>
  );
}

function DisputesSection() {
  const canEdit = useAuthStore((s) => s.hasPermission("disputes", "edit"));
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<Dispute | null>(null);
  const [nextStatus, setNextStatus] = useState<"investigating" | "resolved" | "dismissed">("investigating");
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<Dispute>>(
    "/admin/disputes",
    { query: { status: status || undefined, page } },
    [status, page],
  );

  async function confirm() {
    if (!target) return;
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/admin/disputes/${target.id}`, {
        method: "PATCH",
        body: { status: nextStatus, ...(resolution.trim() ? { resolution: resolution.trim() } : {}) },
      });
      setTarget(null);
      setResolution("");
      reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader title="Litiges" description="Signalements entre passagers et chauffeurs après un trajet." />
      <div className="px-5 py-4 border-b border-line">
        <FilterChips
          label="Statut du litige"
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
          options={[
            { id: "", label: "Tous" },
            { id: "open", label: "Ouverts" },
            { id: "investigating", label: "En instruction" },
            { id: "resolved", label: "Résolus" },
            { id: "dismissed", label: "Classés" },
          ]}
        />
      </div>

      {loading ? (
        <div className="p-4 flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-sm" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState icon={Gavel} title="Aucun litige" description="Aucun litige ne correspond à ce filtre." />
      ) : (
        <div className="flex flex-col">
          {data.data.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-line last:border-0">
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink-primary">{d.reason}</div>
                {d.description && <div className="text-[13px] text-ink-secondary mt-0.5 line-clamp-2">{d.description}</div>}
                <div className="text-xs text-ink-muted mt-0.5">{formatDateTime(d.created_at)}</div>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={DISPUTE_STATUS_TONE[d.status]}>{DISPUTE_STATUS_LABEL[d.status] ?? d.status}</Badge>
                {canEdit && (d.status === "open" || d.status === "investigating") && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setNextStatus(d.status === "open" ? "investigating" : "resolved");
                      setTarget(d);
                    }}
                  >
                    {d.status === "open" ? "Instruire" : "Résoudre"}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {data && (
        <div className="px-5 pb-4">
          <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
        </div>
      )}

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={nextStatus === "investigating" ? "Instruire ce litige" : "Résoudre ce litige"}
      >
        <label htmlFor="dispute-resolution" className="block text-sm font-medium text-ink-primary mb-1.5">
          {nextStatus === "investigating" ? "Notes" : "Décision"} <span className="text-ink-muted font-normal">(facultatif)</span>
        </label>
        <textarea
          id="dispute-resolution"
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          className={TEXTAREA}
        />
        {actionError && (
          <div role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2 mb-3">
            {actionError}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>
            Annuler
          </Button>
          <Button onClick={confirm} disabled={busy}>
            Confirmer
          </Button>
        </div>
      </Modal>
    </Card>
  );
}

export function Moderation() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="SOS et litiges"
        description="Les alertes de sécurité d’abord, puis les litiges signalés par les passagers et les chauffeurs."
      />
      <SosSection />
      <DisputesSection />
    </div>
  );
}
