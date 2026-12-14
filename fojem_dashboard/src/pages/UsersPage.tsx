import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, UserCheck, UserX, Car, ClipboardCheck, RotateCw } from "lucide-react";
import { useApi } from "../lib/useApi";
import { apiFetch, ApiError } from "../lib/api";
import type { Paginated, PlatformUser, Driver } from "../types/api";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SearchInput } from "../components/ui/SearchInput";
import { FilterChips } from "../components/ui/FilterChips";
import { Table, Th, Td, Tr } from "../components/ui/Table";
import { useDebounced } from "../lib/useDebounced";
import { Select } from "../components/ui/Select";
import { Skeleton } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Pagination } from "../components/ui/Pagination";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Tabs, type TabItem } from "../components/ui/Tabs";
import { formatDate } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";
import { DriverDocumentsPanel } from "../components/users/DriverDocumentsPanel";
import { PassengerIdentityPanel } from "../components/users/PassengerIdentityPanel";
import { usePendingDriversQueue } from "../components/users/usePendingDriversQueue";
import {
  ACCOUNT_STATUS_LABEL,
  ACCOUNT_STATUS_TONE,
  DOCUMENT_TYPES_ORDERED,
  VERIFICATION_LABEL,
  VERIFICATION_TONE,
  IDENTITY_STATUS_LABEL,
  IDENTITY_STATUS_TONE,
  IDENTITY_DOC_TYPE_LABEL,
} from "../components/users/statusLabels";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function UsersTab() {
  const canEdit = useAuthStore((s) => s.hasPermission("users", "edit"));
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput.trim());
  const [status, setStatus] = useState("");
  const [identityStatus, setIdentityStatus] = useState("");
  const [page, setPage] = useState(1);
  const [confirmTarget, setConfirmTarget] = useState<PlatformUser | null>(null);
  const [nextStatus, setNextStatus] = useState<"active" | "disabled">("disabled");
  const [selectedForIdentity, setSelectedForIdentity] = useState<PlatformUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<PlatformUser>>(
    "/admin/users",
    {
      query: {
        search: search || undefined,
        account_status: status || undefined,
        identity_status: identityStatus || undefined,
        page,
      },
    },
    [search, status, identityStatus, page],
  );

  async function confirmStatusChange() {
    if (!confirmTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/admin/users/${confirmTarget.id}/status`, {
        method: "PATCH",
        body: { account_status: nextStatus },
      });
      setConfirmTarget(null);
      reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Nom, e-mail ou téléphone"
          aria-label="Rechercher un utilisateur"
          value={searchInput}
          onChange={(e) => {
            setPage(1);
            setSearchInput(e.target.value);
          }}
          onClear={() => {
            setPage(1);
            setSearchInput("");
          }}
        />
        <FilterChips
          label="Statut du compte"
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
          options={[
            { id: "", label: "Tous" },
            { id: "active", label: "Actifs" },
            { id: "disabled", label: "Désactivés" },
            { id: "deleted", label: "Supprimés" },
          ]}
        />
        <Select
          aria-label="Pièce d'identité"
          value={identityStatus}
          onChange={(e) => {
            setPage(1);
            setIdentityStatus(e.target.value);
          }}
        >
          <option value="">Toutes les identités</option>
          <option value="pending">Identité à examiner</option>
          <option value="approved">Identité validée</option>
          <option value="rejected">Identité refusée</option>
          <option value="none">Sans pièce d’identité</option>
        </Select>
      </div>

      <Card className="overflow-hidden">
        {loading && !data ? (
          <div className="p-4 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState icon={Search} title="Aucun utilisateur trouvé" description="Essayez d'élargir votre recherche ou vos filtres." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Nom</Th>
                <Th>Contact</Th>
                <Th>Statut</Th>
                <Th>Profil</Th>
                <Th>Identité</Th>
                <Th>Inscrit le</Th>
                {canEdit && <Th align="right">Action</Th>}
              </tr>
            </thead>
            <tbody>
              {data.data.map((u) => (
                <Tr key={u.id}>
                  <Td className="font-medium text-ink-primary">{u.full_name}</Td>
                  <Td className="text-ink-secondary">
                    <div>{u.email}</div>
                    <div className="text-xs text-ink-muted">{u.phone_number}</div>
                  </Td>
                  <Td>
                    <Badge tone={ACCOUNT_STATUS_TONE[u.account_status]}>{ACCOUNT_STATUS_LABEL[u.account_status]}</Badge>
                  </Td>
                  <Td className="text-ink-secondary">{u.is_driver ? "Chauffeur" : "Passager"}</Td>
                  <Td>
                    {u.identity_status && u.identity_status !== "none" ? (
                      <div className="flex items-center gap-1.5">
                        <Badge tone={IDENTITY_STATUS_TONE[u.identity_status]}>
                          {IDENTITY_STATUS_LABEL[u.identity_status]}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => setSelectedForIdentity(u)}
                          className="text-[13px] text-primary hover:underline font-medium"
                        >
                          {u.identity_status === "pending" ? "Examiner" : "Voir"}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-ink-muted">Non fournie</span>
                    )}
                  </Td>
                  <Td className="text-ink-secondary">{formatDate(u.created_at)}</Td>
                  {canEdit && (
                    <Td align="right">
                      {u.account_status === "active" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setNextStatus("disabled");
                            setConfirmTarget(u);
                          }}
                        >
                          <UserX size={14} aria-hidden="true" /> Désactiver
                        </Button>
                      ) : u.account_status === "disabled" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setNextStatus("active");
                            setConfirmTarget(u);
                          }}
                        >
                          <UserCheck size={14} aria-hidden="true" /> Réactiver
                        </Button>
                      ) : null}
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {data && (
          <div className="px-5 pb-4">
            <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
          </div>
        )}
      </Card>

      <Modal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        title={nextStatus === "disabled" ? "Désactiver ce compte ?" : "Réactiver ce compte ?"}
      >
        <p className="text-sm text-ink-secondary mb-4">
          {nextStatus === "disabled" ? (
            <>
              <strong className="text-ink-primary">{confirmTarget?.full_name}</strong> ne pourra plus se connecter
              tant que son compte reste désactivé.
            </>
          ) : (
            <>
              <strong className="text-ink-primary">{confirmTarget?.full_name}</strong> retrouvera l'accès à son
              compte.
            </>
          )}
        </p>
        {actionError && <div className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2 mb-3">{actionError}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmTarget(null)} disabled={busy}>
            Annuler
          </Button>
          <Button variant={nextStatus === "disabled" ? "danger" : "primary"} onClick={confirmStatusChange} disabled={busy}>
            Confirmer
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!selectedForIdentity}
        onClose={() => setSelectedForIdentity(null)}
        title={`Vérification d'identité · ${selectedForIdentity?.full_name ?? ""}`}
        size="lg"
      >
        {selectedForIdentity && (
          <PassengerIdentityPanel
            user={selectedForIdentity}
            onReviewed={(updated) => {
              reload();
              setSelectedForIdentity(updated);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function DriversTab({ onDriverReviewed }: { onDriverReviewed: (driver: Driver) => void }) {
  const [verification, setVerification] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Driver | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<Driver>>(
    "/admin/drivers",
    { query: { verification_status: verification || undefined, page } },
    [verification, page],
  );

  return (
    <div className="flex flex-col gap-4">
      <FilterChips
        label="Vérification du chauffeur"
        value={verification}
        onChange={(v) => {
          setPage(1);
          setVerification(v);
        }}
        options={[
          { id: "", label: "Tous" },
          { id: "pending", label: "En attente" },
          { id: "approved", label: "Approuvés" },
          { id: "rejected", label: "Refusés" },
        ]}
      />

      <Card className="overflow-hidden">
        {loading && !data ? (
          <div className="p-4 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState icon={Car} title="Aucun chauffeur trouvé" description="Aucun chauffeur ne correspond à ce filtre." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Chauffeur</Th>
                <Th>Compte</Th>
                <Th>Vérification</Th>
                <Th>Note moyenne</Th>
                <Th>Trajets réalisés</Th>
                <Th align="right">Documents</Th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((d) => (
                <Tr key={d.id}>
                  <Td className="font-medium text-ink-primary">{d.user?.full_name ?? "—"}</Td>
                  <Td>
                    {d.user ? (
                      <Badge tone={ACCOUNT_STATUS_TONE[d.user.account_status]}>
                        {ACCOUNT_STATUS_LABEL[d.user.account_status]}
                      </Badge>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={VERIFICATION_TONE[d.verification_status]}>{VERIFICATION_LABEL[d.verification_status]}</Badge>
                  </Td>
                  <Td className="text-ink-secondary tabular">
                    {d.average_rating ? `${String(d.average_rating).replace(".", ",")} / 5` : "—"}
                  </Td>
                  <Td className="text-ink-secondary tabular">{d.total_trips_completed}</Td>
                  <Td align="right">
                    <Button variant="secondary" size="sm" onClick={() => setSelected(d)}>
                      Voir les documents
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {data && (
          <div className="px-5 pb-4">
            <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
          </div>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.user?.full_name ?? "Documents"}
        size="lg"
      >
        {selected && (
          <DriverDocumentsPanel
            driver={selected}
            onReviewed={(updated) => {
              reload();
              onDriverReviewed(updated);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

type PendingQueue = ReturnType<typeof usePendingDriversQueue>;

/**
 * File de travail "À valider" : chauffeurs en attente ayant envoyé au moins
 * une pièce, le plus ancien en premier — l'endroit unique où l'admin
 * active les comptes chauffeurs.
 */
function PendingActivationTab({ queue }: { queue: PendingQueue }) {
  const [selected, setSelected] = useState<Driver | null>(null);
  const { entries, loading, error, truncated, reload, refreshDriver } = queue;
  const total = DOCUMENT_TYPES_ORDERED.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-secondary">
          Chauffeurs en attente de validation ayant envoyé au moins une pièce, du plus ancien au plus récent. Le compte
          est activé automatiquement dès que les {total} pièces sont approuvées.
        </p>
        <Button variant="secondary" size="sm" onClick={reload} disabled={loading}>
          <RotateCw size={14} aria-hidden="true" /> Actualiser
        </Button>
      </div>

      {truncated && (
        <div className="text-sm text-ink-secondary bg-primary-surface rounded-sm px-3 py-2">
          File très longue : seuls les 500 chauffeurs en attente les plus récents ont été analysés.
        </div>
      )}

      <Card className="overflow-hidden">
        {!entries && !error ? (
          <div className="p-4 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !entries || entries.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Aucun compte à valider"
            description="Tous les chauffeurs ayant envoyé des documents ont été traités."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Chauffeur</Th>
                <Th>En attente depuis</Th>
                <Th>Pièces fournies</Th>
                <Th>À examiner</Th>
                <Th align="right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <Tr key={e.driver.id}>
                  <Td>
                    <div className="font-medium text-ink-primary">{e.driver.user?.full_name ?? "—"}</div>
                    <div className="text-xs text-ink-muted">{e.driver.user?.phone_number}</div>
                  </Td>
                  <Td className="text-ink-secondary">{formatDate(e.waitingSince)}</Td>
                  <Td className="text-ink-secondary">
                    {e.provided} / {total}
                    {e.approved > 0 && (
                      <span className="text-xs text-ink-muted"> · {plural(e.approved, "approuvée", "approuvées")}</span>
                    )}
                    {e.rejected > 0 && (
                      <span className="text-xs text-danger"> · {plural(e.rejected, "refusée", "refusées")}</span>
                    )}
                  </Td>
                  <Td>
                    {e.toReview > 0 ? (
                      <Badge tone="warning">{e.toReview} à examiner</Badge>
                    ) : (
                      <span className="text-xs text-ink-muted">En attente du chauffeur</span>
                    )}
                  </Td>
                  <Td align="right">
                    <Button size="sm" variant={e.toReview > 0 ? "primary" : "secondary"} onClick={() => setSelected(e.driver)}>
                      Examiner
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.user?.full_name ?? "Documents"}
        size="lg"
      >
        {selected && <DriverDocumentsPanel driver={selected} onReviewed={(updated) => void refreshDriver(updated)} />}
      </Modal>
    </div>
  );
}

function IdentitiesQueueTab({ onIdentityReviewed }: { onIdentityReviewed?: () => void }) {
  const [identityStatus, setIdentityStatus] = useState<string>("pending");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput.trim());
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PlatformUser | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<PlatformUser>>(
    "/admin/users",
    {
      query: {
        identity_status: identityStatus || undefined,
        search: search || undefined,
        page,
      },
    },
    [identityStatus, search, page],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            placeholder="Nom, téléphone ou e-mail"
            aria-label="Rechercher une identité"
            value={searchInput}
            onChange={(e) => {
              setPage(1);
              setSearchInput(e.target.value);
            }}
            onClear={() => {
              setPage(1);
              setSearchInput("");
            }}
          />
          <FilterChips
            label="Statut de la pièce"
            value={identityStatus}
            onChange={(v) => {
              setPage(1);
              setIdentityStatus(v);
            }}
            options={[
              { id: "pending", label: "À examiner" },
              { id: "approved", label: "Validées" },
              { id: "rejected", label: "Refusées" },
              { id: "", label: "Toutes" },
            ]}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={reload} disabled={loading}>
          <RotateCw size={14} aria-hidden="true" /> Actualiser
        </Button>
      </div>

      <Card className="overflow-hidden">
        {loading && !data ? (
          <div className="p-4 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title={identityStatus === "pending" ? "Aucune pièce à examiner" : "Aucune pièce d’identité"}
            description={
              identityStatus === "pending"
                ? "Toutes les pièces envoyées ont été traitées."
                : "Aucun passager ni chauffeur ne correspond à ces critères."
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Utilisateur</Th>
                <Th>Type de pièce</Th>
                <Th>Numéro</Th>
                <Th>Statut</Th>
                <Th>Envoyée le</Th>
                <Th align="right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <div className="font-medium text-ink-primary flex items-center gap-2">
                      <span>{u.full_name}</span>
                      <Badge tone={u.is_driver ? "primary" : "neutral"} dot={false} className="text-[11px] py-0 px-2">
                        {u.is_driver ? "Chauffeur" : "Passager"}
                      </Badge>
                    </div>
                    <div className="text-xs text-ink-muted">
                      {u.phone_number} · {u.email}
                    </div>
                  </Td>
                  <Td>
                    <span className="font-medium text-ink-primary">
                      {u.identity_document_type ? IDENTITY_DOC_TYPE_LABEL[u.identity_document_type] : "—"}
                    </span>
                  </Td>
                  <Td className="text-ink-secondary">
                    {u.identity_document_number || <span className="text-ink-muted">—</span>}
                  </Td>
                  <Td>
                    <Badge tone={IDENTITY_STATUS_TONE[u.identity_status ?? "none"]}>
                      {IDENTITY_STATUS_LABEL[u.identity_status ?? "none"]}
                    </Badge>
                  </Td>
                  <Td className="text-ink-secondary">
                    {u.identity_submitted_at ? formatDate(u.identity_submitted_at) : formatDate(u.created_at)}
                  </Td>
                  <Td align="right">
                    <Button
                      size="sm"
                      variant={u.identity_status === "pending" ? "primary" : "secondary"}
                      onClick={() => setSelected(u)}
                    >
                      {u.identity_status === "pending" ? "Examiner" : "Voir"}
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        {data && (
          <div className="px-5 pb-4">
            <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
          </div>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={`Dossier d'identité · ${selected?.full_name ?? ""}`}
        size="lg"
      >
        {selected && (
          <PassengerIdentityPanel
            user={selected}
            onReviewed={(updated) => {
              reload();
              setSelected(updated);
              onIdentityReviewed?.();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

type Tab = "users" | "identities" | "pending" | "drivers";

// Onglet dans l'adresse (?onglet=…) : la vue d'ensemble y renvoie directement.
const TAB_PARAM: Record<Tab, string> = {
  users: "utilisateurs",
  identities: "identites",
  pending: "dossiers",
  drivers: "chauffeurs",
};

export function UsersPage() {
  const [params, setParams] = useSearchParams();
  const fromUrl = (Object.keys(TAB_PARAM) as Tab[]).find((k) => TAB_PARAM[k] === params.get("onglet"));
  // La file de validation lit les documents : réservée aux admins qui en ont le droit.
  const canViewDocuments = useAuthStore((s) => s.hasPermission("driver_documents", "view"));
  const tab: Tab = fromUrl && (fromUrl !== "pending" || canViewDocuments) ? fromUrl : "users";
  const setTab = (t: Tab) => setParams(t === "users" ? {} : { onglet: TAB_PARAM[t] }, { replace: true });
  // Chargée au niveau de la page pour que le compteur de l'onglet soit visible d'emblée.
  const queue = usePendingDriversQueue(canViewDocuments);
  const pendingCount = queue.entries?.length ?? null;

  // Compteur des identités en attente (auto-actualisé)
  const pendingIdentities = useApi<Paginated<PlatformUser>>("/admin/users", {
    query: { identity_status: "pending", per_page: 1 },
  });
  const pendingIdentitiesCount = pendingIdentities.data?.total ?? 0;

  const tabs: TabItem<Tab>[] = [
    { id: "users", label: "Tous les utilisateurs" },
    { id: "identities", label: "Identités des passagers", badge: pendingIdentitiesCount },
    ...(canViewDocuments ? [{ id: "pending" as const, label: "Dossiers chauffeurs à valider", badge: pendingCount }] : []),
    { id: "drivers", label: "Chauffeurs" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Utilisateurs"
        description="Comptes des passagers et des chauffeurs, pièces d’identité et dossiers des chauffeurs à valider."
      />

      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Rubriques des utilisateurs" />

      {tab === "users" ? (
        <UsersTab />
      ) : tab === "identities" ? (
        <IdentitiesQueueTab onIdentityReviewed={() => pendingIdentities.reload()} />
      ) : tab === "pending" ? (
        <PendingActivationTab queue={queue} />
      ) : (
        <DriversTab onDriverReviewed={(d) => void queue.refreshDriver(d)} />
      )}
    </div>
  );
}
