import { useState } from "react";
import { UserPlus, Shield, Lock } from "lucide-react";
import { useApi } from "../lib/useApi";
import { apiFetch, ApiError } from "../lib/api";
import type { AdminUser, AdminRole } from "../types/api";
import { Card, CardHeader } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Table, Th, Td, Tr } from "../components/ui/Table";
import { initialsOf, roleLabel } from "../lib/labels";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Skeleton } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Modal } from "../components/ui/Modal";
import { formatDate } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";
import { CommissionSettings } from "../components/finance/CommissionSettings";

/** Rubriques protégées par les droits (clé = `admin_permissions.resource`). */
const RESOURCE_LABELS: Record<string, string> = {
  "*": "Tout le tableau de bord",
  users: "Utilisateurs",
  driver_documents: "Dossiers des chauffeurs",
  trips: "Trajets",
  sos_alerts: "Alertes SOS",
  disputes: "Litiges",
  payout_requests: "Retraits et crédit",
  transactions: "Opérations",
  platform_settings: "Commission",
};
const ACTION_LABELS: Record<string, string> = { view: "voir", edit: "modifier", delete: "supprimer" };
const ACTION_ORDER = ["view", "edit", "delete"];

function AdminUsersSection() {
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin());
  const roles = useApi<{ data: AdminRole[] }>("/admin/admin-roles");
  const { data, loading, error, reload } = useApi<{ data: AdminUser[] }>("/admin/admin-users");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role_id: "" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setFormError(null);
    try {
      await apiFetch("/admin/admin-users", { method: "POST", body: form });
      setOpen(false);
      setForm({ full_name: "", email: "", password: "", role_id: "" });
      reload();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Création impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Comptes de l’équipe"
        description="Les personnes qui ont accès à ce tableau de bord, et leur rôle."
        actions={
          isSuperAdmin ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <UserPlus size={14} aria-hidden="true" /> Nouveau compte
            </Button>
          ) : (
            <span className="text-xs text-ink-muted flex items-center gap-1.5">
              <Lock size={12} aria-hidden="true" /> Réservé aux super administrateurs
            </span>
          )
        }
      />

      {loading ? (
        <div className="p-4 flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 rounded-sm" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState icon={Shield} title="Aucun compte" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Nom</Th>
              <Th>Rôle</Th>
              <Th>Statut</Th>
              <Th>Créé le</Th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((a) => (
              <Tr key={a.id}>
                <Td>
                  <div className="flex items-center gap-3">
                    <span
                      className="w-9 h-9 rounded-full bg-primary-surface text-primary text-[13px] font-semibold flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      {initialsOf(a.full_name)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-ink-primary">{a.full_name}</div>
                      <div className="text-xs text-ink-muted truncate">{a.email}</div>
                    </div>
                  </div>
                </Td>
                <Td className="text-ink-secondary">{roleLabel(a.role?.name)}</Td>
                <Td>
                  <Badge tone={a.is_active ? "success" : "neutral"}>{a.is_active ? "Actif" : "Désactivé"}</Badge>
                </Td>
                <Td className="text-ink-secondary">{formatDate(a.created_at)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Nouveau compte de l’équipe">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-ink-primary" htmlFor="admin-name">Nom complet</label>
            <Input id="admin-name" autoComplete="off" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-ink-primary" htmlFor="admin-email">Adresse e-mail</label>
            <Input id="admin-email" type="email" autoComplete="off" placeholder="nom@bokkoo.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-ink-primary" htmlFor="admin-password">Mot de passe</label>
            <Input id="admin-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-ink-primary" htmlFor="admin-role">Rôle</label>
            <Select id="admin-role" className="w-full" value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })}>
              <option value="">Choisir un rôle</option>
              {roles.data?.data.map((r) => (
                <option key={r.id} value={r.id}>
                  {roleLabel(r.name)}
                </option>
              ))}
            </Select>
          </div>
          {formError && (
            <div role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">
              {formError}
            </div>
          )}
          <div className="flex justify-end gap-2 mt-1">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button onClick={submit} disabled={busy || !form.full_name || !form.email || !form.password || !form.role_id}>
              Créer
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

function RolesSection() {
  const { data, loading, error } = useApi<{ data: AdminRole[] }>("/admin/admin-roles");

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Rôles et droits"
        description="Ce que chaque rôle peut voir et modifier. Les rôles se changent sur le serveur."
      />
      {loading ? (
        <div className="p-4 flex flex-col gap-2">
          <Skeleton className="h-24 rounded-sm" />
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState icon={Shield} title="Aucun rôle" />
      ) : (
        <div className="grid gap-4 p-5 md:grid-cols-3">
          {data.data.map((r) => {
            // Droits regroupés par rubrique : « Trajets · voir, modifier ».
            const byResource = new Map<string, string[]>();
            for (const p of r.permissions) byResource.set(p.resource, [...(byResource.get(p.resource) ?? []), p.action]);
            return (
              <div key={r.id} className="rounded-sm border border-line p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Shield size={16} className="text-primary" aria-hidden="true" />
                  <span className="text-sm font-semibold text-ink-primary">{roleLabel(r.name)}</span>
                </div>
                <ul className="flex flex-col gap-1.5 text-[13px]">
                  {[...byResource.entries()].map(([resource, actions]) => (
                    <li key={resource} className="flex justify-between gap-3">
                      <span className="text-ink-primary">{RESOURCE_LABELS[resource] ?? resource}</span>
                      <span className="text-ink-muted text-right">
                        {ACTION_ORDER.filter((a) => actions.includes(a))
                          .map((a) => ACTION_LABELS[a])
                          .join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function Administration() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Administration"
        description="Les comptes de l’équipe, leurs droits et la commission prise sur le crédit des chauffeurs."
      />
      <AdminUsersSection />
      <CommissionSettings />
      <RolesSection />
    </div>
  );
}
