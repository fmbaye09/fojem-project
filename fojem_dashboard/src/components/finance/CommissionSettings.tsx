import { useState } from "react";
import { Percent, Plus } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { apiFetch, ApiError } from "../../lib/api";
import type { PlatformSetting } from "../../types/api";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Skeleton } from "../ui/Skeleton";
import { ErrorState } from "../ui/ErrorState";
import { Modal } from "../ui/Modal";
import { formatXof } from "../../lib/utils";
import { useAuthStore } from "../../store/useAuthStore";

type Form = {
  zone_name: string;
  commission_pct: string;
  commission_min: string;
  commission_max: string;
  center_lat: string;
  center_lng: string;
  radius_km: string;
};

const EMPTY: Form = {
  zone_name: "",
  commission_pct: "15",
  commission_min: "100",
  commission_max: "1000",
  center_lat: "",
  center_lng: "",
  radius_km: "20",
};

function pct(value: string) {
  return `${parseFloat(value).toLocaleString("fr-FR")} %`;
}

/**
 * Commission FOJËM prise sur le crédit des chauffeurs : un réglage par
 * défaut, et des zones (cercle autour d'un centre) qui le remplacent pour
 * les trajets qui y partent. La plus petite zone l'emporte.
 */
export function CommissionSettings() {
  const canEdit = useAuthStore((s) => s.hasPermission("platform_settings", "edit"));
  const { data, loading, error, reload } = useApi<{ data: PlatformSetting[] }>("/admin/platform-settings");
  const [editing, setEditing] = useState<PlatformSetting | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<PlatformSetting | null>(null);

  const isDefault = editing !== null && editing !== "new" && editing.is_default;

  function open(target: PlatformSetting | "new") {
    setFormError(null);
    setEditing(target);
    setForm(
      target === "new"
        ? EMPTY
        : {
            zone_name: target.zone_name,
            commission_pct: String(parseFloat(target.commission_pct)),
            commission_min: String(parseFloat(target.commission_min)),
            commission_max: String(parseFloat(target.commission_max)),
            center_lat: target.center_lat?.toString() ?? "",
            center_lng: target.center_lng?.toString() ?? "",
            radius_km: target.radius_km?.toString() ?? "",
          },
    );
  }

  async function submit() {
    if (!editing) return;
    setBusy(true);
    setFormError(null);
    const body: Record<string, string | number> = {
      zone_name: form.zone_name,
      commission_pct: Number(form.commission_pct),
      commission_min: Number(form.commission_min),
      commission_max: Number(form.commission_max),
    };
    if (!isDefault) {
      body.center_lat = Number(form.center_lat);
      body.center_lng = Number(form.center_lng);
      body.radius_km = Number(form.radius_km);
    }
    try {
      if (editing === "new") {
        await apiFetch("/admin/platform-settings", { method: "POST", body });
      } else {
        await apiFetch(`/admin/platform-settings/${editing.id}`, { method: "PATCH", body });
      }
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? Object.values(err.fields ?? {})[0]?.[0] ?? err.message : "Enregistrement impossible.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/platform-settings/${toDelete.id}`, { method: "DELETE" });
      setToDelete(null);
      reload();
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof Form, label: string, hint?: string) => (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-ink-primary" htmlFor={`commission-${key}`}>
        {label}
      </label>
      <Input
        id={`commission-${key}`}
        type={key === "zone_name" ? "text" : "number"}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
      {hint && <span className="text-xs text-ink-muted">{hint}</span>}
    </div>
  );

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-2 p-4 border-b border-line">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary flex items-center gap-2">
            <Percent size={16} /> Commission FOJËM
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Prise sur le crédit du chauffeur pour chaque place, quand le passager a voyagé.
          </p>
        </div>
        {canEdit && (
          <Button variant="secondary" onClick={() => open("new")}>
            <Plus size={14} /> Ajouter une zone
          </Button>
        )}
      </div>
      {loading ? (
        <div className="p-4">
          <Skeleton className="h-16 rounded-sm" />
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-2.5 font-medium">Zone</th>
              <th className="px-4 py-2.5 font-medium">Taux</th>
              <th className="px-4 py-2.5 font-medium">Par place</th>
              {canEdit && <th className="px-4 py-2.5 font-medium text-right">Action</th>}
            </tr>
          </thead>
          <tbody>
            {(data?.data ?? []).map((s) => (
              <tr key={s.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5">
                  <div className="font-medium text-ink-primary flex items-center gap-2">
                    {s.zone_name}
                    {s.is_default && <Badge tone="neutral">Partout ailleurs</Badge>}
                  </div>
                  {!s.is_default && s.radius_km !== null && (
                    <div className="text-xs text-ink-muted">
                      {s.radius_km} km autour de {s.center_lat}, {s.center_lng}
                    </div>
                  )}
                </td>
                <td className="px-4 py-2.5 text-ink-secondary tabular-nums">{pct(s.commission_pct)}</td>
                <td className="px-4 py-2.5 text-ink-secondary tabular-nums">
                  {formatXof(s.commission_min)} à {formatXof(s.commission_max)}
                </td>
                {canEdit && (
                  <td className="px-4 py-2.5 text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" onClick={() => open(s)}>
                        Modifier
                      </Button>
                      {!s.is_default && (
                        <Button variant="danger" onClick={() => setToDelete(s)}>
                          Supprimer
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Nouvelle zone" : `Commission : ${editing?.zone_name ?? ""}`}
      >
        <div className="flex flex-col gap-3">
          {field("zone_name", "Nom")}
          <div className="grid grid-cols-3 gap-3">
            {field("commission_pct", "Taux (%)")}
            {field("commission_min", "Minimum (FCFA)")}
            {field("commission_max", "Maximum (FCFA)")}
          </div>
          {!isDefault && (
            <>
              <div className="grid grid-cols-3 gap-3">
                {field("center_lat", "Latitude du centre")}
                {field("center_lng", "Longitude du centre")}
                {field("radius_km", "Rayon (km)")}
              </div>
              <p className="text-xs text-ink-muted">
                S'applique aux trajets qui partent dans ce cercle. Exemple : Thiès, 14.79 et -16.93, 25 km.
              </p>
            </>
          )}
          {formError && <div className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">{formError}</div>}
          <div className="flex justify-end gap-2 mt-1">
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>
              Annuler
            </Button>
            <Button onClick={submit} disabled={busy}>
              Enregistrer
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={toDelete !== null} onClose={() => setToDelete(null)} title="Supprimer cette zone ?">
        <p className="text-sm text-ink-secondary mb-4">
          Les trajets qui partent de <strong className="text-ink-primary">{toDelete?.zone_name}</strong> suivront le
          réglage par défaut.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setToDelete(null)} disabled={busy}>
            Annuler
          </Button>
          <Button variant="danger" onClick={remove} disabled={busy}>
            Supprimer
          </Button>
        </div>
      </Modal>
    </Card>
  );
}
