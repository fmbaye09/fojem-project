import { Users, Car, Route, CalendarClock, ShieldAlert, Gavel, IdCard, Banknote, UserCheck } from "lucide-react";
import { useApi } from "../lib/useApi";
import type { OverviewResponse, TimeseriesResponse } from "../types/api";
import { StatTile } from "../components/ui/StatTile";
import { Card, CardHeader } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/ErrorState";
import { TimeseriesChart } from "../components/charts/TimeseriesChart";
import { CategoryBarChart, type CategoryDatum } from "../components/charts/CategoryBarChart";
import { CATEGORICAL_COLORS } from "../lib/chartColors";
import { COLORS } from "../lib/theme";
import { compactNumber, dailySeries, sumSeries } from "../lib/series";
import { formatXof } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";

type StatusRows = { status: string; count: number }[];

/**
 * Le backend renvoie `{ statut: nombre }` (pluck Laravel), qui devient `[]`
 * quand il n'y a aucune réservation : on accepte les deux formes.
 */
function toStatusRows(value: StatusRows | Record<string, number> | undefined): StatusRows {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  return Object.entries(value).map(([status, count]) => ({ status, count: Number(count) || 0 }));
}

function bookingsCount(rows: StatusRows): number {
  return rows.reduce((sum, r) => sum + r.count, 0);
}

// Ordre fixe (jamais par rang de valeur) — chaque statut garde toujours la
// même couleur, y compris absent (compte 0) ou présent seul.
const TRIP_STATUS_ORDER = ["open", "full", "in_progress", "completed", "cancelled"] as const;
const TRIP_STATUS_LABELS: Record<string, string> = {
  open: "Ouverts",
  full: "Complets",
  in_progress: "En route",
  completed: "Terminés",
  cancelled: "Annulés",
};

// Statuts de réservation canoniques (6, la taille de la palette catégorielle
// validée) — `no_show`, plus rare, est replié dans "Autres" plutôt que de
// forcer une 7e teinte non validée.
const BOOKING_STATUS_ORDER = [
  "pending_driver",
  "confirmed",
  "completed",
  "rejected",
  "cancelled_driver",
  "cancelled_passenger",
] as const;
const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending_driver: "En attente chauffeur",
  confirmed: "Confirmées",
  completed: "Terminées",
  rejected: "Refusées",
  cancelled_driver: "Annulées (chauffeur)",
  cancelled_passenger: "Annulées (passager)",
};
const OTHER_BOOKING_COLOR = COLORS.inkMuted; // statuts repliés, pas une identité propre

function tripStatusData(byStatus: Record<string, number> | undefined): CategoryDatum[] {
  if (!byStatus) return [];
  return TRIP_STATUS_ORDER.filter((k) => (byStatus[k] ?? 0) > 0).map((k) => ({
    key: k,
    label: TRIP_STATUS_LABELS[k],
    value: byStatus[k] ?? 0,
    color: CATEGORICAL_COLORS[TRIP_STATUS_ORDER.indexOf(k) % CATEGORICAL_COLORS.length],
  }));
}

function bookingStatusData(rows: StatusRows): CategoryDatum[] {
  const known: CategoryDatum[] = [];
  let otherTotal = 0;
  for (const status of BOOKING_STATUS_ORDER) {
    const row = rows.find((r) => r.status === status);
    if (row && row.count > 0) {
      known.push({
        key: status,
        label: BOOKING_STATUS_LABELS[status],
        value: row.count,
        color: CATEGORICAL_COLORS[BOOKING_STATUS_ORDER.indexOf(status) % CATEGORICAL_COLORS.length],
      });
    }
  }
  for (const row of rows) {
    if (!(BOOKING_STATUS_ORDER as readonly string[]).includes(row.status)) otherTotal += row.count;
  }
  if (otherTotal > 0) {
    known.push({ key: "other", label: "Autres statuts", value: otherTotal, color: OTHER_BOOKING_COLOR });
  }
  return known;
}

/**
 * Répartition des chauffeurs par statut de vérification — couleurs de
 * statut (vert/gris/rouge), pas la palette catégorielle : ce sont de vrais
 * jugements (approuvé/en attente/rejeté), les mêmes tons que les badges de
 * la page Utilisateurs.
 */
function driverVerificationData(o: OverviewResponse | null): CategoryDatum[] {
  if (!o) return [];
  const rejected = Math.max(0, o.drivers.total - o.drivers.pending_verification - o.drivers.approved);
  const rows: CategoryDatum[] = [
    { key: "approved", label: "Approuvés", value: o.drivers.approved, color: COLORS.success },
    { key: "pending", label: "En attente", value: o.drivers.pending_verification, color: COLORS.inkMuted },
    { key: "rejected", label: "Rejetés", value: rejected, color: COLORS.danger },
  ];
  return rows.filter((r) => r.value > 0);
}

const TODAY = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
}

export function Overview() {
  const overview = useApi<OverviewResponse>("/admin/overview");
  const timeseries = useApi<TimeseriesResponse>("/admin/stats/timeseries");
  const admin = useAuthStore((s) => s.admin);
  const can = useAuthStore((s) => s.hasPermission);

  if (overview.error) return <ErrorState message={overview.error} />;

  const o = overview.data;
  const tripsOpen = o?.trips_by_status?.["open"] ?? 0;
  const tripsInProgress = o?.trips_by_status?.["in_progress"] ?? 0;

  const ts = timeseries.data;
  const tripsSeries = ts ? dailySeries(ts.from, ts.to, ts.trips_per_day) : [];
  const revenueSeries = ts ? dailySeries(ts.from, ts.to, ts.revenue_per_day) : [];

  const tripStatusChart = tripStatusData(o?.trips_by_status);
  const driverVerificationChart = driverVerificationData(o);
  const bookingsToday = toStatusRows(o?.bookings_today_by_status);
  const bookingsThisWeek = toStatusRows(o?.bookings_this_week_by_status);
  const bookingWeekChart = bookingStatusData(bookingsThisWeek);

  const firstName = admin?.full_name?.split(" ")[0];
  const pending = o?.drivers.pending_verification ?? 0;
  const identities = o?.identities_pending;
  const payouts = o?.payout_requests_pending;

  // « À traiter » : ce qui attend une action, avec un lien vers la page où la faire.
  const todo = [
    {
      label: "Chauffeurs à vérifier",
      value: pending,
      icon: UserCheck,
      to: can("driver_documents", "view") ? "/users?onglet=dossiers" : undefined,
      hint: pending > 0 ? "Dossiers à examiner" : "Aucun dossier en attente",
    },
    ...(identities !== undefined
      ? [
          {
            label: "Identités de passagers",
            value: identities,
            icon: IdCard,
            to: can("users", "view") ? "/users?onglet=identites" : undefined,
            hint: identities > 0 ? "Pièces à examiner" : "Aucune pièce en attente",
          },
        ]
      : []),
    {
      label: "Alertes SOS ouvertes",
      value: o?.sos_alerts_open ?? 0,
      icon: ShieldAlert,
      urgent: true,
      to: can("sos_alerts", "view") ? "/moderation" : undefined,
      hint: (o?.sos_alerts_open ?? 0) > 0 ? "À prendre en charge" : "Aucune alerte en cours",
    },
    {
      label: "Litiges ouverts",
      value: o?.disputes_open ?? 0,
      icon: Gavel,
      to: can("disputes", "view") ? "/moderation" : undefined,
      hint: (o?.disputes_open ?? 0) > 0 ? "À instruire" : "Aucun litige en cours",
    },
    ...(payouts !== undefined
      ? [
          {
            label: "Retraits à payer",
            value: payouts,
            icon: Banknote,
            to: can("payout_requests", "view") ? "/finance" : undefined,
            hint: payouts > 0 ? "Demandes de chauffeurs" : "Aucune demande en attente",
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={firstName ? `${greeting()}, ${firstName}` : "Vue d’ensemble"}
        description={
          <span className="first-letter:uppercase inline-block">
            {TODAY.format(new Date())} · chiffres en direct de la plateforme
          </span>
        }
      />

      <section className="flex flex-col gap-3" aria-labelledby="todo-title">
        <h2 id="todo-title" className="text-base font-semibold text-ink-primary">
          À traiter
        </h2>
        <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-4">
          {overview.loading
            ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-md" />)
            : todo.map((t) => (
                <StatTile
                  key={t.label}
                  label={t.label}
                  value={t.value}
                  icon={t.icon}
                  hint={t.hint}
                  to={t.to}
                  tone={t.value > 0 ? ("urgent" in t && t.urgent ? "urgent" : "attention") : "default"}
                />
              ))}
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="activity-title">
        <h2 id="activity-title" className="text-base font-semibold text-ink-primary">
          Activité
        </h2>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {overview.loading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-md" />)
          ) : (
            <>
              <StatTile label="Utilisateurs actifs" value={o?.users_active ?? 0} icon={Users} />
              <StatTile
                label="Chauffeurs approuvés"
                value={o?.drivers.approved ?? 0}
                icon={Car}
                hint={`${o?.drivers.total ?? 0} chauffeur${(o?.drivers.total ?? 0) > 1 ? "s" : ""} inscrit${(o?.drivers.total ?? 0) > 1 ? "s" : ""}`}
              />
              <StatTile
                label="Trajets ouverts"
                value={tripsOpen}
                icon={Route}
                to={can("trips", "view") ? "/trips" : undefined}
                hint={tripsInProgress ? `${tripsInProgress} en route en ce moment` : "Aucun trajet en route"}
              />
              <StatTile
                label="Réservations aujourd’hui"
                value={bookingsCount(bookingsToday)}
                icon={CalendarClock}
                hint={`${bookingsCount(bookingsThisWeek)} depuis lundi`}
              />
            </>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <CardHeader
            title="Trajets publiés par jour"
            description={
              ts
                ? `${sumSeries(tripsSeries).toLocaleString("fr-FR")} trajets sur les 30 derniers jours`
                : "30 derniers jours"
            }
          />
          <div className="px-3 pt-4 pb-3">
            {timeseries.loading ? (
              <Skeleton className="h-[220px] mx-2" />
            ) : timeseries.error ? (
              <ErrorState message={timeseries.error} />
            ) : sumSeries(tripsSeries) > 0 ? (
              <TimeseriesChart data={tripsSeries} name="Trajets" />
            ) : (
              <p className="text-sm text-ink-muted py-20 text-center">Aucun trajet publié sur la période.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Commissions prélevées par jour"
            description={
              ts
                ? `${formatXof(sumSeries(revenueSeries))} sur les 30 derniers jours, bonus de bienvenue compris`
                : "30 derniers jours"
            }
          />
          <div className="px-3 pt-4 pb-3">
            {timeseries.loading ? (
              <Skeleton className="h-[220px] mx-2" />
            ) : timeseries.error ? (
              <ErrorState message={timeseries.error} />
            ) : sumSeries(revenueSeries) > 0 ? (
              <TimeseriesChart
                data={revenueSeries}
                name="Commissions"
                valueFormatter={compactNumber}
                tooltipFormatter={formatXof}
              />
            ) : (
              <p className="text-sm text-ink-muted py-20 text-center">Aucune commission prélevée sur la période.</p>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        <Card>
          <CardHeader title="Trajets par statut" description="Depuis le lancement" />
          <div className="px-5 py-4">
            {overview.loading ? (
              <Skeleton className="h-[140px]" />
            ) : tripStatusChart.length > 0 ? (
              <CategoryBarChart data={tripStatusChart} />
            ) : (
              <p className="text-sm text-ink-muted py-8 text-center">Aucun trajet enregistré.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Réservations de la semaine" description="Depuis lundi, par statut" />
          <div className="px-5 py-4">
            {overview.loading ? (
              <Skeleton className="h-[140px]" />
            ) : bookingWeekChart.length > 0 ? (
              <CategoryBarChart data={bookingWeekChart} />
            ) : (
              <p className="text-sm text-ink-muted py-8 text-center">Aucune réservation cette semaine.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Vérification des chauffeurs" description="Tous les chauffeurs inscrits" />
          <div className="px-5 py-4">
            {overview.loading ? (
              <Skeleton className="h-[100px]" />
            ) : driverVerificationChart.length > 0 ? (
              <CategoryBarChart data={driverVerificationChart} />
            ) : (
              <p className="text-sm text-ink-muted py-8 text-center">Aucun chauffeur inscrit.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
