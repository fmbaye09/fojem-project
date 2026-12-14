import { useState } from "react";
import { Wallet } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { apiFetch, ApiError } from "../../lib/api";
import type { DriverCredit, Paginated, PlatformUser, WalletTransaction } from "../../types/api";
import { Card, CardHeader } from "../ui/Card";
import { SearchInput } from "../ui/SearchInput";
import { Table, Th, Td, Tr } from "../ui/Table";
import { useDebounced } from "../../lib/useDebounced";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Skeleton } from "../ui/Skeleton";
import { EmptyState } from "../ui/EmptyState";
import { formatDateTime, formatXof } from "../../lib/utils";
import { useAuthStore } from "../../store/useAuthStore";

/** Vu du chauffeur : « Retrait rendu » plutôt que « Remboursement ». */
const TYPE_LABEL: Record<string, string> = {
  recharge: "Recharge",
  bonus: "Bonus de bienvenue",
  commission: "Commission",
  commission_hold: "Commission réservée",
  commission_release: "Commission rendue",
  bonus_expiry: "Bonus expiré",
  payout: "Retrait",
  refund: "Retrait rendu",
  adjustment: "Ajustement",
  payment: "Ancien gain",
};

/**
 * Crédit d'un chauffeur : recherche, soldes, historique et recharge
 * manuelle (le chauffeur a payé Bokkoo par Wave hors de l'appli).
 */
export function DriverCreditSection() {
  const canCredit = useAuthStore((s) => s.hasPermission("payout_requests", "edit"));
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const [driver, setDriver] = useState<PlatformUser | null>(null);
  const [credit, setCredit] = useState<{ credit: DriverCredit; transactions: WalletTransaction[] } | null>(null);
  const [loadingCredit, setLoadingCredit] = useState(false);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const { data: results, loading } = useApi<Paginated<PlatformUser>>(
    "/admin/users",
    { query: { search: query || undefined, is_driver: true, per_page: 6 } },
    [query],
  );

  async function select(user: PlatformUser) {
    setDriver(user);
    setMessage(null);
    setLoadingCredit(true);
    try {
      setCredit(await apiFetch(`/admin/drivers/${user.id}/credit`));
    } catch (err) {
      setCredit(null);
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : "Crédit introuvable." });
    } finally {
      setLoadingCredit(false);
    }
  }

  async function recharge() {
    if (!driver) return;
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch(`/admin/drivers/${driver.id}/credit`, {
        method: "POST",
        body: { amount: Number(amount), reference: reference || undefined },
      });
      setMessage({ ok: true, text: `${formatXof(amount)} ajoutés au crédit de ${driver.full_name}.` });
      setAmount("");
      setReference("");
      await select(driver);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : "Recharge impossible." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Crédit des chauffeurs"
        description="Soldes et historique d’un chauffeur. Créditez-le à la main quand il a payé Bokkoo par Wave."
      />

      <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-3">
          <SearchInput
            aria-label="Rechercher un chauffeur"
            placeholder="Nom ou téléphone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            className="sm:w-full"
          />
          {loading && !results ? (
            <Skeleton className="h-24 rounded-sm" />
          ) : (results?.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-muted px-1">Aucun chauffeur trouvé.</p>
          ) : (
            <ul className="flex flex-col gap-1" aria-label="Chauffeurs">
              {(results?.data ?? []).map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => select(u)}
                    aria-pressed={driver?.id === u.id}
                    className={cn(
                      "w-full text-left px-3 py-2.5 rounded-sm text-sm border transition-colors",
                      driver?.id === u.id
                        ? "border-primary bg-primary-surface/60"
                        : "border-transparent hover:bg-bg",
                    )}
                  >
                    <span className="text-ink-primary font-medium">{u.full_name}</span>
                    <span className="block text-xs text-ink-muted tabular">{u.phone_number}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          {!driver ? (
            <EmptyState icon={Wallet} title="Choisissez un chauffeur" description="Son crédit et son historique s’afficheront ici." />
          ) : loadingCredit ? (
            <Skeleton className="h-40 rounded-sm" />
          ) : credit ? (
            <>
              <div>
                <h3 className="text-base font-semibold text-ink-primary">{driver.full_name}</h3>
                <p className="text-xs text-ink-muted tabular">{driver.phone_number}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["Disponible", credit.credit.available, "Ce qu’il peut engager en commissions"],
                    ["Rechargé", credit.credit.balance, "Retirable"],
                    ["Bonus", credit.credit.bonus, credit.credit.bonus_expires_at ? `Jusqu’au ${formatDateTime(credit.credit.bonus_expires_at)}` : "Non retirable"],
                    ["Réservé", credit.credit.held, "Commissions des trajets à venir"],
                  ] as const
                ).map(([label, value, hint], i) => (
                  <div
                    key={label}
                    className={cn("rounded-sm p-3.5", i === 0 ? "bg-primary text-white" : "border border-line")}
                  >
                    <div className={cn("text-xs", i === 0 ? "text-white/75" : "text-ink-muted")}>{label}</div>
                    <div className={cn("text-lg font-semibold tabular mt-0.5", i === 0 ? "text-white" : "text-ink-primary")}>
                      {formatXof(value)}
                    </div>
                    <div className={cn("text-[11px] mt-1 leading-snug", i === 0 ? "text-white/70" : "text-ink-muted")}>{hint}</div>
                  </div>
                ))}
              </div>

              {canCredit && (
                <form
                  className="flex flex-wrap items-end gap-3 rounded-sm bg-bg p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    recharge();
                  }}
                >
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-ink-primary" htmlFor="credit-amount">
                      Montant reçu (FCFA)
                    </label>
                    <Input id="credit-amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1 min-w-40">
                    <label className="text-sm font-medium text-ink-primary" htmlFor="credit-reference">
                      Référence Wave
                    </label>
                    <Input id="credit-reference" value={reference} onChange={(e) => setReference(e.target.value)} />
                  </div>
                  <Button type="submit" disabled={busy || !(Number(amount) > 0)}>
                    Créditer
                  </Button>
                </form>
              )}

              <div>
                <h3 className="text-sm font-semibold text-ink-primary mb-2">Historique</h3>
                {credit.transactions.length === 0 ? (
                  <p className="text-sm text-ink-muted">Aucun mouvement pour l’instant.</p>
                ) : (
                  <div className="border border-line rounded-sm overflow-hidden">
                    <Table>
                      <thead>
                        <tr>
                          <Th>Mouvement</Th>
                          <Th align="right">Montant</Th>
                          <Th>Date</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {credit.transactions.map((t) => (
                          <Tr key={t.id}>
                            <Td className="text-ink-primary py-2.5">
                              {TYPE_LABEL[t.type] ?? t.type}
                              {t.external_reference && <span className="block text-xs text-ink-muted">{t.external_reference}</span>}
                            </Td>
                            <Td align="right" className="tabular text-ink-primary py-2.5 whitespace-nowrap">{formatXof(t.amount)}</Td>
                            <Td className="text-ink-secondary py-2.5 whitespace-nowrap">{formatDateTime(t.created_at)}</Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                )}
              </div>
            </>
          ) : null}
          {message && (
            <div
              role="status"
              className={`text-sm rounded-sm px-3 py-2 ${message.ok ? "text-success bg-success-surface" : "text-danger bg-danger-surface"}`}
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
