import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Wallet, Receipt, Check, X } from "lucide-react";
import { useApi } from "../lib/useApi";
import { apiFetch, ApiError } from "../lib/api";
import type { Paginated, Transaction, PayoutRequest } from "../types/api";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Select } from "../components/ui/Select";
import { Skeleton } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Pagination } from "../components/ui/Pagination";
import { Modal } from "../components/ui/Modal";
import { PageHeader } from "../components/ui/PageHeader";
import { Tabs, type TabItem } from "../components/ui/Tabs";
import { FilterChips } from "../components/ui/FilterChips";
import { Table, Th, Td, Tr } from "../components/ui/Table";
import { formatDateTime, formatXof } from "../lib/utils";
import { PAYMENT_METHOD_LABELS, PAYOUT_STATUS_LABELS, TRANSACTION_TYPE_LABELS, TX_STATUS_LABELS, txTypeLabel } from "../lib/labels";
import { useAuthStore } from "../store/useAuthStore";
import { DriverCreditSection } from "../components/finance/DriverCreditSection";

const TX_STATUS_TONE = { completed: "success", pending: "warning", failed: "danger" } as const;
const PAYOUT_STATUS_TONE = { pending: "warning", processed: "success", rejected: "neutral" } as const;

/** Sens d'une opération pour la plateforme : ce qui entre, ce qui sort. */
const OUTGOING = new Set(["payout", "commission_release", "bonus_expiry"]);

function TransactionsSection() {
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const { data, loading, error } = useApi<Paginated<Transaction>>(
    "/admin/transactions",
    { query: { type: type || undefined, status: status || undefined, page } },
    [type, status, page],
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Toutes les opérations"
        description="Recharges, commissions, bonus et retraits, de la plus récente à la plus ancienne."
        actions={
          <Select
            aria-label="Type d'opération"
            value={type}
            onChange={(e) => {
              setPage(1);
              setType(e.target.value);
            }}
          >
            <option value="">Tous les types</option>
            {Object.entries(TRANSACTION_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        }
      />
      <div className="px-5 pt-4">
        <FilterChips
          label="Statut de l'opération"
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
          options={[
            { id: "", label: "Toutes" },
            { id: "completed", label: "Réussies" },
            { id: "pending", label: "En attente" },
            { id: "failed", label: "Échouées" },
          ]}
        />
      </div>

      <div className="mt-4 border-t border-line">
        {loading && !data ? (
          <div className="p-5 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState icon={Receipt} title="Aucune opération" description="Aucune opération ne correspond à ces filtres." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Utilisateur</Th>
                <Th>Opération</Th>
                <Th align="right">Montant</Th>
                <Th>Statut</Th>
                <Th>Date</Th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((t) => (
                <Tr key={t.id}>
                  <Td className="text-ink-primary font-medium">{t.user?.full_name ?? "—"}</Td>
                  <Td className="text-ink-secondary">
                    {txTypeLabel(t.type)}
                    {t.payment_method && t.payment_method !== "wallet" && (
                      <span className="block text-xs text-ink-muted">
                        {PAYMENT_METHOD_LABELS[t.payment_method] ?? t.payment_method}
                      </span>
                    )}
                  </Td>
                  <Td align="right" className="tabular whitespace-nowrap text-ink-primary">
                    {OUTGOING.has(t.type) ? "− " : ""}
                    {formatXof(t.amount)}
                  </Td>
                  <Td>
                    <Badge tone={TX_STATUS_TONE[t.status as keyof typeof TX_STATUS_TONE] ?? "neutral"}>
                      {TX_STATUS_LABELS[t.status] ?? t.status}
                    </Badge>
                  </Td>
                  <Td className="text-ink-secondary whitespace-nowrap">{formatDateTime(t.created_at)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {data && (
        <div className="px-5 pb-4">
          <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
        </div>
      )}
    </Card>
  );
}

function PayoutRequestsSection({ onChanged }: { onChanged: () => void }) {
  const canEdit = useAuthStore((s) => s.hasPermission("payout_requests", "edit"));
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<PayoutRequest | null>(null);
  const [decision, setDecision] = useState<"processed" | "rejected">("processed");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<PayoutRequest>>(
    "/admin/payout-requests",
    { query: { status: status || undefined, page } },
    [status, page],
  );

  function ask(p: PayoutRequest, d: "processed" | "rejected") {
    setActionError(null);
    setDecision(d);
    setTarget(p);
  }

  async function confirm() {
    if (!target) return;
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/admin/payout-requests/${target.id}/process`, {
        method: "PATCH",
        body: { status: decision },
      });
      setTarget(null);
      reload();
      onChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Demandes de retrait"
        description="Envoyez le montant sur le Wave du chauffeur, puis marquez la demande comme payée. Le montant a déjà quitté son crédit."
      />
      <div className="px-5 pt-4">
        <FilterChips
          label="Statut du retrait"
          value={status}
          onChange={(v) => {
            setPage(1);
            setStatus(v);
          }}
          options={[
            { id: "pending", label: "À payer" },
            { id: "processed", label: "Payés" },
            { id: "rejected", label: "Refusés" },
            { id: "", label: "Tous" },
          ]}
        />
      </div>

      <div className="mt-4 border-t border-line">
        {loading && !data ? (
          <div className="p-5 flex flex-col gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title={status === "pending" ? "Aucun retrait à payer" : "Aucune demande de retrait"}
            description={status === "pending" ? "Les nouvelles demandes des chauffeurs apparaîtront ici." : undefined}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Chauffeur</Th>
                <Th align="right">Montant</Th>
                <Th>Wave</Th>
                <Th>Demandé le</Th>
                <Th>Statut</Th>
                {canEdit && <Th align="right">Action</Th>}
              </tr>
            </thead>
            <tbody>
              {data.data.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <div className="text-ink-primary font-medium">{p.driver?.user?.full_name ?? "—"}</div>
                    {p.driver?.user?.phone_number && (
                      <div className="text-xs text-ink-muted tabular">{p.driver.user.phone_number}</div>
                    )}
                  </Td>
                  <Td align="right" className="text-ink-primary font-semibold tabular whitespace-nowrap">
                    {formatXof(p.amount)}
                  </Td>
                  <Td className="text-ink-secondary tabular">{p.destination_ref ?? "—"}</Td>
                  <Td className="text-ink-secondary whitespace-nowrap">{formatDateTime(p.created_at)}</Td>
                  <Td>
                    <Badge tone={PAYOUT_STATUS_TONE[p.status]}>{PAYOUT_STATUS_LABELS[p.status] ?? p.status}</Badge>
                  </Td>
                  {canEdit && (
                    <Td align="right">
                      {p.status === "pending" && (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" onClick={() => ask(p, "processed")}>
                            <Check size={14} aria-hidden="true" /> Marquer payé
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => ask(p, "rejected")}>
                            <X size={14} aria-hidden="true" /> Refuser
                          </Button>
                        </div>
                      )}
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {data && (
        <div className="px-5 pb-4">
          <Pagination page={data.current_page} lastPage={data.last_page} total={data.total} onChange={setPage} />
        </div>
      )}

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={decision === "processed" ? "Confirmer le paiement" : "Refuser ce retrait ?"}
      >
        <p className="text-sm text-ink-secondary mb-5">
          {decision === "processed" ? (
            <>
              Confirmez que <strong className="text-ink-primary">{target ? formatXof(target.amount) : ""}</strong> ont été
              envoyés sur le Wave de {target?.driver?.user?.full_name ?? "ce chauffeur"}
              {target?.destination_ref ? ` (${target.destination_ref})` : ""}. Il sera prévenu.
            </>
          ) : (
            <>
              Les <strong className="text-ink-primary">{target ? formatXof(target.amount) : ""}</strong> reviennent sur le
              crédit du chauffeur, qui est prévenu.
            </>
          )}
        </p>
        {actionError && (
          <div role="alert" className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2 mb-3">
            {actionError}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>
            Annuler
          </Button>
          <Button variant={decision === "rejected" ? "danger" : "primary"} onClick={confirm} disabled={busy}>
            {decision === "processed" ? "Oui, c’est payé" : "Refuser le retrait"}
          </Button>
        </div>
      </Modal>
    </Card>
  );
}

type Tab = "payouts" | "credit" | "operations";
const TAB_PARAM: Record<Tab, string> = { payouts: "retraits", credit: "credit", operations: "operations" };

export function Finance() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = (Object.keys(TAB_PARAM) as Tab[]).find((k) => TAB_PARAM[k] === params.get("onglet")) ?? "payouts";
  const setTab = (t: Tab) => setParams(t === "payouts" ? {} : { onglet: TAB_PARAM[t] }, { replace: true });

  const pending = useApi<Paginated<PayoutRequest>>("/admin/payout-requests", { query: { status: "pending", per_page: 1 } });

  const tabs: TabItem<Tab>[] = [
    { id: "payouts", label: "Retraits à payer", badge: pending.data?.total ?? null },
    { id: "credit", label: "Crédit des chauffeurs" },
    { id: "operations", label: "Opérations" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Finance"
        description="Les retraits demandés par les chauffeurs, leur crédit prépayé et toutes les opérations d’argent."
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Rubriques de la finance" />
      {tab === "payouts" ? (
        <PayoutRequestsSection onChanged={pending.reload} />
      ) : tab === "credit" ? (
        <DriverCreditSection />
      ) : (
        <TransactionsSection />
      )}
    </div>
  );
}
