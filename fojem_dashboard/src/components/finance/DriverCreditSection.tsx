import { useState } from "react";
import { Search, Wallet } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { apiFetch, ApiError } from "../../lib/api";
import type { DriverCredit, Paginated, PlatformUser, WalletTransaction } from "../../types/api";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Skeleton } from "../ui/Skeleton";
import { EmptyState } from "../ui/EmptyState";
import { formatDateTime, formatXof } from "../../lib/utils";
import { useAuthStore } from "../../store/useAuthStore";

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
 * manuelle (le chauffeur a payé FOJËM par Wave hors de l'appli).
 */
export function DriverCreditSection() {
  const canCredit = useAuthStore((s) => s.hasPermission("payout_requests", "edit"));
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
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
      <div className="p-4 border-b border-line">
        <h2 className="text-sm font-semibold text-ink-primary flex items-center gap-2">
          <Wallet size={16} /> Crédit des chauffeurs
        </h2>
        <p className="text-xs text-ink-secondary mt-0.5">
          Soldes, historique, et recharge manuelle quand un chauffeur a payé FOJËM par Wave.
        </p>
      </div>

      <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-2">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search.trim());
            }}
          >
            <Input
              aria-label="Rechercher un chauffeur"
              placeholder="Nom ou téléphone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button type="submit" variant="secondary" aria-label="Rechercher">
              <Search size={14} />
            </Button>
          </form>
          {loading ? (
            <Skeleton className="h-24 rounded-sm" />
          ) : (
            <ul className="flex flex-col">
              {(results?.data ?? []).map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => select(u)}
                    className={`w-full text-left px-3 py-2 rounded-sm text-sm hover:bg-bg ${
                      driver?.id === u.id ? "bg-bg font-semibold" : ""
                    }`}
                  >
                    <span className="text-ink-primary">{u.full_name}</span>
                    <span className="block text-xs text-ink-muted">{u.phone_number}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          {!driver ? (
            <EmptyState icon={Wallet} title="Choisissez un chauffeur" description="Son crédit et son historique s'afficheront ici." />
          ) : loadingCredit ? (
            <Skeleton className="h-40 rounded-sm" />
          ) : credit ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Disponible", credit.credit.available],
                  ["Rechargé", credit.credit.balance],
                  ["Bonus", credit.credit.bonus],
                  ["Réservé", credit.credit.held],
                ].map(([label, value]) => (
                  <div key={label as string} className="rounded-sm border border-line p-3">
                    <div className="text-xs text-ink-muted">{label}</div>
                    <div className="text-base font-semibold text-ink-primary tabular-nums">{formatXof(value as number)}</div>
                  </div>
                ))}
              </div>
              {credit.credit.bonus_expires_at && (
                <p className="text-xs text-ink-secondary">Bonus valable jusqu'au {formatDateTime(credit.credit.bonus_expires_at)}.</p>
              )}

              {canCredit && (
                <form
                  className="flex flex-wrap items-end gap-2"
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

              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-ink-muted">
                    <th className="py-2 font-medium">Mouvement</th>
                    <th className="py-2 font-medium">Montant</th>
                    <th className="py-2 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {credit.transactions.map((t) => (
                    <tr key={t.id} className="border-b border-line last:border-0">
                      <td className="py-2 text-ink-primary">
                        {TYPE_LABEL[t.type] ?? t.type}
                        {t.external_reference && <span className="block text-xs text-ink-muted">{t.external_reference}</span>}
                      </td>
                      <td className="py-2 tabular-nums text-ink-secondary">{formatXof(t.amount)}</td>
                      <td className="py-2 text-ink-secondary">{formatDateTime(t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
