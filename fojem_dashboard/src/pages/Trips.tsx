import { useState } from "react";
import { useDebounced } from "../lib/useDebounced";
import { Route as RouteIcon, ArrowRight, Users, Luggage, Car, MapPin, ChevronRight } from "lucide-react";
import { useApi } from "../lib/useApi";
import { apiFetch, ApiError } from "../lib/api";
import type { AdminTrip, AdminTripDetail, Paginated, TripStatus } from "../types/api";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { PageHeader } from "../components/ui/PageHeader";
import { SearchInput } from "../components/ui/SearchInput";
import { FilterChips, type FilterChip } from "../components/ui/FilterChips";
import { Table, Th, Td, Tr } from "../components/ui/Table";
import { Skeleton } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Pagination } from "../components/ui/Pagination";
import { Modal } from "../components/ui/Modal";
import { formatDateTime, formatTime, formatXof } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_TONE,
  CLOSED_BY_LABEL,
  TRIP_STATUS_LABEL,
  TRIP_STATUS_PLURAL,
  TRIP_STATUS_TONE,
  isTripCancellable,
} from "../components/trips/tripLabels";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Date de départ affichée : horaire prévu, ou création pour un départ immédiat. */
function departureLabel(trip: AdminTrip): string {
  const iso = trip.scheduled_at ?? trip.created_at;
  if (!iso) return "—";
  return trip.departure_type === "now" ? `Immédiat · ${formatDateTime(iso)}` : formatDateTime(iso);
}

function routeLabel(trip: AdminTrip) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{trip.origin_name ?? "Départ"}</span>
      <ArrowRight size={13} className="text-ink-muted shrink-0" />
      <span>{trip.destination_name ?? "Arrivée"}</span>
    </span>
  );
}

function TripDetailModal({
  tripId,
  onClose,
  onCancelled,
}: {
  tripId: string | null;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const canEdit = useAuthStore((s) => s.hasPermission("trips", "edit"));
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi<{ trip: AdminTripDetail }>(
    tripId ? `/admin/trips/${tripId}` : null,
    { pollInterval: false },
    [tripId],
  );
  const trip = data?.trip;

  function close() {
    setConfirming(false);
    setReason("");
    setActionError(null);
    onClose();
  }

  async function cancelTrip() {
    if (!trip) return;
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/admin/trips/${trip.id}/cancel`, { method: "POST", body: { reason: reason.trim() } });
      setConfirming(false);
      setReason("");
      reload();
      onCancelled();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Annulation impossible.");
    } finally {
      setBusy(false);
    }
  }

  const activeBookings = trip?.bookings.filter(
    (b) => b.status === "pending_driver" || b.status === "confirmed",
  ).length ?? 0;

  return (
    <Modal open={!!tripId} onClose={close} title="Détail du trajet" size="lg">
      {loading && !trip ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 rounded-sm" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : trip ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-base font-semibold text-ink-primary">{routeLabel(trip)}</div>
              <div className="text-xs text-ink-muted mt-0.5">{departureLabel(trip)}</div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Badge tone={TRIP_STATUS_TONE[trip.status]}>{TRIP_STATUS_LABEL[trip.status]}</Badge>
              {trip.status === "cancelled" && trip.closed_by && (
                <span className="text-xs text-ink-muted">Annulé {CLOSED_BY_LABEL[trip.closed_by]}</span>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <dt className="text-xs text-ink-muted">Chauffeur</dt>
              <dd className="text-ink-primary font-medium">{trip.driver?.full_name ?? "—"}</dd>
              {trip.driver?.phone_number && <dd className="text-xs text-ink-secondary">{trip.driver.phone_number}</dd>}
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Véhicule</dt>
              <dd className="text-ink-primary font-medium">
                {trip.vehicle ? [trip.vehicle.brand, trip.vehicle.model].filter(Boolean).join(" ") || "—" : "—"}
              </dd>
              {trip.vehicle && <dd className="text-xs text-ink-secondary">{trip.vehicle.plate_number}</dd>}
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Prix par place</dt>
              <dd className="text-ink-primary font-medium">{formatXof(trip.price_per_seat)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Places restantes</dt>
              <dd className="text-ink-primary font-medium">{trip.seats_available}</dd>
              {trip.women_only && <dd className="text-xs text-ink-secondary">Réservé aux femmes</dd>}
            </div>
          </dl>

          {trip.stops.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink-primary flex items-center gap-2 mb-2">
                <MapPin size={15} /> Arrêts ({trip.stops.length})
              </h3>
              <ol className="border border-line rounded-sm divide-y divide-line">
                {trip.stops.map((stop) => {
                  const passed =
                    trip.status === "in_progress" &&
                    trip.last_passed_stop_position !== null &&
                    stop.position <= trip.last_passed_stop_position;
                  return (
                    <li key={stop.id} className="flex items-start gap-3 px-3 py-2 text-sm">
                      <span className="w-12 shrink-0 font-medium text-ink-primary">
                        {stop.scheduled_at ? formatTime(stop.scheduled_at) : "—"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-ink-primary">{stop.name}</div>
                        {stop.address && stop.address !== stop.name && (
                          <div className="text-xs text-ink-muted truncate">{stop.address}</div>
                        )}
                      </div>
                      <span className="text-xs text-ink-secondary whitespace-nowrap">
                        {stop.position === 0 ? "Départ" : formatXof(stop.price_from_origin)}
                      </span>
                      {passed && <Badge tone="success">Franchi</Badge>}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-ink-primary flex items-center gap-2 mb-2">
              <Users size={15} /> Passagers ({trip.bookings.length})
            </h3>
            {trip.bookings.length === 0 ? (
              <p className="text-sm text-ink-muted">Aucune réservation sur ce trajet.</p>
            ) : (
              <div className="border border-line rounded-sm overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-ink-muted border-b border-line">
                      <th className="px-3 py-2 font-medium">Passager</th>
                      <th className="px-3 py-2 font-medium">Tronçon</th>
                      <th className="px-3 py-2 font-medium">Places</th>
                      <th className="px-3 py-2 font-medium">Montant</th>
                      <th className="px-3 py-2 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trip.bookings.map((b) => (
                      <tr key={b.id} className="border-b border-line last:border-0">
                        <td className="px-3 py-2">
                          <div className="text-ink-primary">{b.passenger?.full_name ?? "Passager supprimé"}</div>
                          {b.passenger?.phone_number && (
                            <div className="text-xs text-ink-muted">{b.passenger.phone_number}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-ink-secondary whitespace-nowrap">
                          {b.boarding_stop && b.alighting_stop ? `${b.boarding_stop} → ${b.alighting_stop}` : "Trajet complet"}
                        </td>
                        <td className="px-3 py-2 text-ink-secondary">
                          {b.seat_numbers.length > 0 ? `n° ${b.seat_numbers.join(", ")}` : b.seat_count}
                          {b.has_heavy_luggage && (
                            <Luggage size={13} className="inline ml-1.5 text-primary" aria-label="Bagages lourds" />
                          )}
                        </td>
                        <td className="px-3 py-2 text-ink-secondary whitespace-nowrap">{formatXof(b.price_charged)}</td>
                        <td className="px-3 py-2">
                          <Badge tone={BOOKING_STATUS_TONE[b.status]}>
                            {b.status === "confirmed" && b.started_at ? "À bord" : BOOKING_STATUS_LABEL[b.status]}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {canEdit && isTripCancellable(trip.status) && (
            <div className="border-t border-line pt-4">
              {!confirming ? (
                <div className="flex justify-end">
                  <Button variant="secondary" className="!text-danger" onClick={() => setConfirming(true)}>
                    Annuler ce trajet
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-ink-secondary">
                    {activeBookings > 0
                      ? `${plural(activeBookings, "réservation en cours sera annulée", "réservations en cours seront annulées")} et les passagers prévenus.`
                      : "Aucune réservation en cours sur ce trajet."}{" "}
                    Le motif est conservé dans le journal d'audit.
                  </p>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Motif de l'annulation (obligatoire)"
                    aria-label="Motif de l'annulation"
                    className="w-full h-20 px-3.5 py-2 rounded-sm border border-line text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                  {actionError && (
                    <div className="text-sm text-danger bg-danger-surface rounded-sm px-3 py-2">{actionError}</div>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
                      Retour
                    </Button>
                    <Button variant="danger" onClick={cancelTrip} disabled={busy || reason.trim().length < 3}>
                      Confirmer l'annulation
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

type StatusFilter = "" | TripStatus;

export function Trips() {
  const [status, setStatus] = useState<StatusFilter>("");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput.trim());
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi<Paginated<AdminTrip>>(
    "/admin/trips",
    {
      query: {
        status: status || undefined,
        search: search || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
      },
    },
    [status, search, dateFrom, dateTo, page],
  );

  const hasFilters = !!(status || search || dateFrom || dateTo);
  const statusOptions: FilterChip<StatusFilter>[] = [
    { id: "", label: "Tous" },
    ...(Object.keys(TRIP_STATUS_LABEL) as TripStatus[]).map((s) => ({ id: s, label: TRIP_STATUS_PLURAL[s] })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trajets"
        description="Tous les trajets publiés et leurs passagers. Ouvrez un trajet pour voir le détail ou l’annuler en cas de problème."
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 px-5 py-4 border-b border-line">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={searchInput}
              onChange={(e) => { setPage(1); setSearchInput(e.target.value); }}
              onClear={() => { setPage(1); setSearchInput(""); }}
              placeholder="Ville, chauffeur ou téléphone"
              aria-label="Rechercher un trajet"
            />
            <div className="flex items-center gap-2 text-[13px] text-ink-secondary w-full sm:w-auto">
              <label className="flex items-center gap-2 flex-1 sm:flex-none min-w-0">
                Du
                <Input type="date" value={dateFrom} onChange={(e) => { setPage(1); setDateFrom(e.target.value); }} className="w-full sm:w-[150px] min-w-0" />
              </label>
              <label className="flex items-center gap-2 flex-1 sm:flex-none min-w-0">
                au
                <Input type="date" value={dateTo} onChange={(e) => { setPage(1); setDateTo(e.target.value); }} className="w-full sm:w-[150px] min-w-0" />
              </label>
            </div>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStatus("");
                  setSearchInput("");
                  setDateFrom("");
                  setDateTo("");
                  setPage(1);
                }}
              >
                Effacer les filtres
              </Button>
            )}
          </div>
          <FilterChips
            label="Statut du trajet"
            options={statusOptions}
            value={status}
            onChange={(v) => { setPage(1); setStatus(v); }}
          />
        </div>

        {loading && !data ? (
          <div className="p-5 flex flex-col gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-sm" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} />
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            icon={RouteIcon}
            title="Aucun trajet"
            description={hasFilters ? "Aucun trajet ne correspond à ces filtres." : "Aucun trajet n’a encore été publié."}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Trajet</Th>
                <Th>Chauffeur</Th>
                <Th>Places</Th>
                <Th align="right">Prix par place</Th>
                <Th>Statut</Th>
                <Th className="w-10" aria-label="Ouvrir" />
              </tr>
            </thead>
            <tbody>
              {data.data.map((trip) => (
                <Tr key={trip.id} onClick={() => setSelectedId(trip.id)} aria-label={`Ouvrir le trajet ${trip.origin_name ?? ""} vers ${trip.destination_name ?? ""}`}>
                  <Td>
                    <div className="text-ink-primary font-medium">{routeLabel(trip)}</div>
                    <div className="text-xs text-ink-muted mt-0.5">{departureLabel(trip)}</div>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <div className="text-ink-primary">{trip.driver?.full_name ?? "—"}</div>
                    {trip.vehicle && (
                      <div className="text-xs text-ink-muted flex items-center gap-1 mt-0.5">
                        <Car size={12} aria-hidden="true" /> {trip.vehicle.plate_number}
                      </div>
                    )}
                  </Td>
                  <Td className="text-ink-secondary whitespace-nowrap">
                    <span className="tabular">
                      {plural(trip.confirmed_bookings_count, "réservée", "réservées")} · {plural(trip.seats_available, "libre", "libres")}
                    </span>
                    {trip.pending_bookings_count > 0 && (
                      <div className="text-xs text-warning font-medium mt-0.5">
                        {plural(trip.pending_bookings_count, "demande en attente", "demandes en attente")}
                      </div>
                    )}
                  </Td>
                  <Td align="right" className="text-ink-primary tabular whitespace-nowrap">{formatXof(trip.price_per_seat)}</Td>
                  <Td>
                    <Badge tone={TRIP_STATUS_TONE[trip.status]}>{TRIP_STATUS_LABEL[trip.status]}</Badge>
                  </Td>
                  <Td className="text-ink-muted">
                    <ChevronRight size={16} aria-hidden="true" />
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

      <TripDetailModal tripId={selectedId} onClose={() => setSelectedId(null)} onCancelled={reload} />
    </div>
  );
}
