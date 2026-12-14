import type { ReactNode } from "react";
import { Star, CheckCircle2, CalendarCheck, UserPlus } from "lucide-react";
import { useApi } from "../lib/useApi";
import type {
  TimeseriesResponse,
  AcceptanceRateResponse,
  AverageRatingResponse,
  TransactionsBreakdownResponse,
  NewAccountsTimeseriesResponse,
} from "../types/api";
import { Card, CardHeader } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/ErrorState";
import { TimeseriesChart } from "../components/charts/TimeseriesChart";
import { StatTile } from "../components/ui/StatTile";
import { Meter } from "../components/charts/Meter";
import { CategoryBarChart, type CategoryDatum } from "../components/charts/CategoryBarChart";
import { CHART } from "../lib/theme";
import { dailySeries, sumSeries, type DailyPoint } from "../lib/series";
import { PAYMENT_METHOD_LABELS, TRANSACTION_TYPE_LABELS } from "../lib/labels";

/**
 * Une répartition classée par nombre : une seule couleur, le libellé et la
 * valeur écrite au bout de la barre portent l'identité. (Plus de types de
 * transaction que de teintes validées : une couleur par type obligerait à
 * en réutiliser.)
 */
function toCategoryData(
  raw: Record<string, { count: number }> | undefined,
  labels: Record<string, string>,
): CategoryDatum[] {
  if (!raw) return [];
  return Object.entries(raw)
    .map(([key, v]) => ({ key, label: labels[key] ?? key, value: Number(v.count) || 0, color: CHART.series }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;

function DailyCard({
  title,
  description,
  loading,
  error,
  data,
  name,
  empty,
}: {
  title: string;
  description: ReactNode;
  loading: boolean;
  error: string | null;
  data: DailyPoint[];
  name: string;
  empty: string;
}) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="px-3 pt-4 pb-3">
        {loading ? (
          <Skeleton className="h-[220px] mx-2" />
        ) : error ? (
          <ErrorState message={error} />
        ) : sumSeries(data) > 0 ? (
          <TimeseriesChart data={data} name={name} />
        ) : (
          <p className="text-sm text-ink-muted py-20 text-center">{empty}</p>
        )}
      </div>
    </Card>
  );
}

export function Stats() {
  const timeseries = useApi<TimeseriesResponse>("/admin/stats/timeseries");
  const acceptance = useApi<AcceptanceRateResponse>("/admin/stats/booking-acceptance-rate");
  const rating = useApi<AverageRatingResponse>("/admin/stats/average-rating");
  const txBreakdown = useApi<TransactionsBreakdownResponse>("/admin/stats/transactions-breakdown");
  const newAccounts = useApi<NewAccountsTimeseriesResponse>("/admin/stats/new-accounts-timeseries");

  const ts = timeseries.data;
  const na = newAccounts.data;
  const bookingsSeries = ts ? dailySeries(ts.from, ts.to, ts.bookings_per_day) : [];
  const newPassengers = na ? dailySeries(na.from, na.to, na.new_passengers_per_day) : [];
  const newDrivers = na ? dailySeries(na.from, na.to, na.new_drivers_per_day) : [];
  const byType = toCategoryData(txBreakdown.data?.by_type, TRANSACTION_TYPE_LABELS);
  const byMethod = toCategoryData(txBreakdown.data?.by_payment_method, PAYMENT_METHOD_LABELS);

  const bookingsTotal = sumSeries(bookingsSeries);
  const passengersTotal = sumSeries(newPassengers);
  const driversTotal = sumSeries(newDrivers);

  const a = acceptance.data;
  const acceptancePct = a?.acceptance_rate != null ? `${Math.round(a.acceptance_rate * 100)} %` : "—";
  const r = rating.data;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Statistiques"
        description="Les 30 derniers jours, jour par jour. Un jour sans activité compte pour zéro : rien n’est estimé."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {acceptance.loading ? (
          <Skeleton className="h-[150px] rounded-md" />
        ) : acceptance.error ? (
          <Card className="p-4">
            <ErrorState message={acceptance.error} />
          </Card>
        ) : (
          <StatTile
            label="Réservations acceptées"
            value={acceptancePct}
            icon={CheckCircle2}
            hint={
              a && a.decided_bookings > 0
                ? `${a.accepted_bookings} sur ${plural(a.decided_bookings, "demande traitée", "demandes traitées")} par les chauffeurs`
                : "Aucune demande traitée sur la période"
            }
          >
            <Meter ratio={a?.acceptance_rate ?? null} />
          </StatTile>
        )}

        {rating.loading ? (
          <Skeleton className="h-[150px] rounded-md" />
        ) : rating.error ? (
          <Card className="p-4">
            <ErrorState message={rating.error} />
          </Card>
        ) : (
          <StatTile
            label="Note moyenne des chauffeurs"
            value={r?.platform_average_rating != null ? `${r.platform_average_rating.toFixed(1).replace(".", ",")} / 5` : "—"}
            icon={Star}
            hint={
              r && r.rated_drivers_count > 0
                ? `Sur ${plural(r.rated_drivers_count, "chauffeur noté", "chauffeurs notés")}`
                : "Aucun chauffeur noté pour l’instant"
            }
          />
        )}

        {timeseries.loading ? (
          <Skeleton className="h-[150px] rounded-md" />
        ) : (
          <StatTile
            label="Réservations sur 30 jours"
            value={timeseries.error ? "—" : bookingsTotal.toLocaleString("fr-FR")}
            icon={CalendarCheck}
            hint="Toutes les demandes des passagers"
          />
        )}

        {newAccounts.loading ? (
          <Skeleton className="h-[150px] rounded-md" />
        ) : (
          <StatTile
            label="Nouveaux comptes sur 30 jours"
            value={newAccounts.error ? "—" : (passengersTotal + driversTotal).toLocaleString("fr-FR")}
            icon={UserPlus}
            hint={
              newAccounts.error
                ? undefined
                : `${plural(passengersTotal, "passager", "passagers")} · ${plural(driversTotal, "chauffeur", "chauffeurs")}`
            }
          />
        )}
      </div>

      <DailyCard
        title="Réservations par jour"
        description={ts ? `${plural(bookingsTotal, "réservation", "réservations")} sur les 30 derniers jours` : "30 derniers jours"}
        loading={timeseries.loading}
        error={timeseries.error}
        data={bookingsSeries}
        name="Réservations"
        empty="Aucune réservation sur la période."
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <DailyCard
          title="Nouveaux passagers par jour"
          description={na ? `${plural(passengersTotal, "inscription", "inscriptions")} sur 30 jours` : "30 derniers jours"}
          loading={newAccounts.loading}
          error={newAccounts.error}
          data={newPassengers}
          name="Nouveaux passagers"
          empty="Aucune inscription de passager sur la période."
        />
        <DailyCard
          title="Nouveaux chauffeurs par jour"
          description={na ? `${plural(driversTotal, "inscription", "inscriptions")} sur 30 jours` : "30 derniers jours"}
          loading={newAccounts.loading}
          error={newAccounts.error}
          data={newDrivers}
          name="Nouveaux chauffeurs"
          empty="Aucune inscription de chauffeur sur la période."
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <CardHeader title="Opérations par type" description="Nombre d’opérations réussies, 30 derniers jours" />
          <div className="px-5 py-4">
            {txBreakdown.loading ? (
              <Skeleton className="h-[160px]" />
            ) : txBreakdown.error ? (
              <ErrorState message={txBreakdown.error} />
            ) : byType.length > 0 ? (
              <CategoryBarChart data={byType} />
            ) : (
              <p className="text-sm text-ink-muted py-10 text-center">Aucune opération sur la période.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Moyens de paiement" description="Nombre d’opérations réussies, 30 derniers jours" />
          <div className="px-5 py-4">
            {txBreakdown.loading ? (
              <Skeleton className="h-[160px]" />
            ) : txBreakdown.error ? (
              <ErrorState message={txBreakdown.error} />
            ) : byMethod.length > 0 ? (
              <CategoryBarChart data={byMethod} />
            ) : (
              <p className="text-sm text-ink-muted py-10 text-center">Aucune opération sur la période.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
