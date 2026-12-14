import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import { RefreshCw, Siren, Car, MapPin, Clock, ArrowRight, Map as MapIcon } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { useApi } from "../lib/useApi";
import type { MapSosAlertItem, MapTripItem, MapTripsResponse } from "../types/api";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/ErrorState";
import { EmptyState } from "../components/ui/EmptyState";
import { arrivalMarker, carMarker, departureMarker, ROUTE, sosMarker } from "../components/map/markers";
import { cn, formatXof } from "../lib/utils";

const SENEGAL_CENTER: [number, number] = [14.6928, -17.25];
const POLL_MS = 8000;
/** Au-delà, la position d'une voiture en route est signalée comme ancienne. */
const STALE_MINUTES = 5;

type FilterMode = "all" | "in_progress" | "open" | "sos";

const isLive = (t: MapTripItem) => t.status === "in_progress";
const vehiclePosition = (t: MapTripItem): [number, number] => [
  t.current_lat || t.origin_lat,
  t.current_lng || t.origin_lng,
];

const OLD_DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const CLOCK = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** « à l'instant », « il y a 4 min », « il y a 2 h », puis « le 9 nov. à 14:32 ». */
function since(iso: string | null): { label: string; minutes: number } | null {
  if (!iso) return null;
  const date = new Date(iso);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return { label: "à l’instant", minutes };
  if (minutes < 60) return { label: `il y a ${minutes} min`, minutes };
  if (minutes < 24 * 60) return { label: `il y a ${Math.floor(minutes / 60)} h`, minutes };
  return { label: `le ${OLD_DAY.format(date)} à ${CLOCK.format(date)}`, minutes };
}

const DEPARTURE = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function stopsLabel(t: MapTripItem): string | null {
  if (!Array.isArray(t.waypoints) || t.waypoints.length === 0) return null;
  const named = t.waypoints.map((w) => w.name?.trim()).filter((n): n is string => !!n);
  const unnamed = t.waypoints.length - named.length;
  const parts = [...named];
  if (unnamed > 0) parts.push(`${unnamed} autre${unnamed > 1 ? "s" : ""} arrêt${unnamed > 1 ? "s" : ""}`);
  return parts.join(" · ");
}

function tripStatusBadge(t: MapTripItem) {
  if (isLive(t)) return <Badge tone="success">En route</Badge>;
  if (t.status === "full") return <Badge tone="neutral">Complet</Badge>;
  return <Badge tone="neutral">À venir</Badge>;
}

function MapFlyTo({ target }: { target: { pos: [number, number]; key: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target.pos, 12, { duration: 0.8 });
  }, [map, target]);
  return null;
}

/** Cadre la carte sur tout ce qui est suivi, une seule fois au chargement. */
function FitOnce({ points }: { points: [number, number][] }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || points.length === 0) return;
    done.current = true;
    map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 11 });
  }, [map, points]);
  return null;
}

function Legend() {
  const item = (swatch: ReactNode, label: string) => (
    <li className="flex items-center gap-2">
      {swatch}
      <span>{label}</span>
    </li>
  );
  return (
    <ul
      className="absolute left-3 bottom-3 z-[500] flex flex-wrap gap-x-4 gap-y-1.5 rounded-sm bg-surface/95 border border-line shadow-card px-3 py-2 text-xs text-ink-secondary"
      aria-label="Légende de la carte"
    >
      {item(
        <span className="w-4 h-4 rounded-full bg-primary border-2 border-white shadow flex items-center justify-center">
          <Car size={9} className="text-citron" aria-hidden="true" />
        </span>,
        "En route",
      )}
      {item(<span className="w-3.5 h-3.5 rounded-full bg-white border-[3px] border-primary" />, "Départ à venir")}
      {item(<span className="w-3.5 h-3.5 rounded-full bg-ink-primary border-2 border-white shadow" />, "Arrivée")}
      {item(<span className="w-3.5 h-3.5 rounded-full bg-danger border-2 border-white shadow" />, "Alerte SOS")}
    </ul>
  );
}

export function MapView() {
  const { data, loading, error, reload } = useApi<MapTripsResponse>("/admin/map/trips", { pollInterval: POLL_MS });
  const [filter, setFilter] = useState<FilterMode>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ pos: [number, number]; key: number } | null>(null);

  const trips = useMemo(() => data?.trips ?? [], [data]);
  const sosAlerts = useMemo(() => data?.sos_alerts ?? [], [data]);

  const liveCount = trips.filter(isLive).length;
  const openCount = trips.length - liveCount;

  const shownTrips = useMemo(() => {
    if (filter === "sos") return [];
    if (filter === "in_progress") return trips.filter(isLive);
    if (filter === "open") return trips.filter((t) => !isLive(t));
    // En route d'abord : c'est ce qu'on surveille.
    return [...trips].sort((a, b) => Number(isLive(b)) - Number(isLive(a)));
  }, [trips, filter]);
  const showSos = filter === "all" || filter === "sos";

  const allPoints = useMemo<[number, number][]>(
    () => [
      ...trips.flatMap((t) => [vehiclePosition(t), [t.destination_lat, t.destination_lng] as [number, number]]),
      ...sosAlerts.map((s) => [s.lat, s.lng] as [number, number]),
    ],
    [trips, sosAlerts],
  );

  // Une clé neuve à chaque demande : recliquer le même trajet recentre aussi.
  const flyCount = useRef(0);
  const flyTo = (pos: [number, number]) => setFlyTarget({ pos, key: ++flyCount.current });

  const selectTrip = (t: MapTripItem) => {
    setSelectedId(t.id);
    flyTo(vehiclePosition(t));
  };

  const filters: { id: FilterMode; label: string; count: number }[] = [
    { id: "all", label: "Tout", count: trips.length + sosAlerts.length },
    { id: "in_progress", label: "En route", count: liveCount },
    { id: "open", label: "À venir", count: openCount },
    { id: "sos", label: "SOS", count: sosAlerts.length },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Carte en direct"
        description="Les voitures en route, les départs à venir et les alertes SOS. La carte se met à jour toutes les 8 secondes."
        actions={
          <>
            <div role="group" aria-label="Filtrer la carte" className="flex items-center rounded-sm border border-line bg-surface p-1 gap-0.5">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "h-8 px-3 rounded-[6px] text-[13px] font-medium transition-colors whitespace-nowrap",
                    filter === f.id ? "bg-primary text-white" : "text-ink-secondary hover:bg-bg hover:text-ink-primary",
                    f.id === "sos" && f.count > 0 && filter !== f.id && "text-danger",
                  )}
                >
                  {f.label} <span className="tabular opacity-80">{f.count}</span>
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={() => reload()} aria-label="Actualiser la carte">
              <RefreshCw size={14} className={loading ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
              Actualiser
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-4 lg:h-[calc(100vh-210px)] lg:min-h-[560px]">
        <Card className="bk-map relative overflow-hidden p-0 h-[440px] lg:h-full">
          <MapContainer center={SENEGAL_CENTER} zoom={8} style={{ height: "100%" }}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitOnce points={allPoints} />
            <MapFlyTo target={flyTarget} />

            {shownTrips.map((t) => {
              const live = isLive(t);
              const selected = selectedId === t.id;
              const path: [number, number][] = [
                [t.origin_lat, t.origin_lng],
                ...(Array.isArray(t.waypoints)
                  ? t.waypoints
                      .filter((w) => typeof w.lat === "number" && typeof w.lng === "number")
                      .map((w) => [w.lat, w.lng] as [number, number])
                  : []),
                [t.destination_lat, t.destination_lng],
              ];
              const seen = since(t.location_updated_at);
              return (
                <div key={t.id}>
                  <Polyline
                    positions={path}
                    pathOptions={{
                      color: live ? ROUTE.live : ROUTE.planned,
                      weight: selected ? 6 : live ? 4 : 3,
                      opacity: selected ? 0.95 : live ? 0.8 : 0.6,
                      dashArray: live ? undefined : "2 8",
                      lineCap: "round",
                    }}
                    eventHandlers={{ click: () => setSelectedId(t.id) }}
                  />
                  <Marker
                    position={vehiclePosition(t)}
                    icon={live ? carMarker(selected) : departureMarker(selected)}
                    eventHandlers={{ click: () => setSelectedId(t.id) }}
                  >
                    <Popup>
                      <div className="min-w-[200px] flex flex-col gap-1">
                        <div className="font-semibold text-[14px]">
                          {t.origin_name} → {t.destination_name}
                        </div>
                        <div className="text-ink-secondary">
                          {live ? "En route" : t.status === "full" ? "Complet" : "Départ à venir"}
                          {!live && t.scheduled_at && ` · ${DEPARTURE.format(new Date(t.scheduled_at))}`}
                        </div>
                        {t.driver && (
                          <div>
                            {t.driver.full_name} · <span className="tabular">{t.driver.phone_number}</span>
                          </div>
                        )}
                        {t.vehicle && (
                          <div className="text-ink-secondary">
                            {t.vehicle.make} {t.vehicle.model} · {t.vehicle.plate_number}
                          </div>
                        )}
                        <div className="text-ink-secondary">
                          {t.seats_available} place{t.seats_available > 1 ? "s" : ""} libre{t.seats_available > 1 ? "s" : ""} ·{" "}
                          {formatXof(t.price_per_seat)}
                        </div>
                        {live && seen && <div className="text-ink-muted">Position reçue {seen.label}</div>}
                      </div>
                    </Popup>
                  </Marker>
                  <Marker position={[t.destination_lat, t.destination_lng]} icon={arrivalMarker()}>
                    <Popup>
                      <span className="font-semibold">Arrivée</span> · {t.destination_name}
                    </Popup>
                  </Marker>
                </div>
              );
            })}

            {showSos &&
              sosAlerts.map((s) => (
                <Marker key={s.id} position={[s.lat, s.lng]} icon={sosMarker()} zIndexOffset={1000}>
                  <Popup>
                    <div className="flex flex-col gap-1 min-w-[180px]">
                      <div className="font-semibold text-danger">Alerte SOS</div>
                      <div>
                        {s.user_name} · <span className="tabular">{s.user_phone}</span>
                      </div>
                      {s.triggered_at && <div className="text-ink-muted">Déclenchée {since(s.triggered_at)?.label}</div>}
                    </div>
                  </Popup>
                </Marker>
              ))}
          </MapContainer>
          <Legend />
        </Card>

        <Card className="flex flex-col overflow-hidden lg:h-full max-h-[640px] lg:max-h-none">
          <CardHeader
            title="Suivi"
            description={
              data
                ? `${liveCount} en route · ${openCount} à venir${sosAlerts.length ? ` · ${sosAlerts.length} SOS` : ""}`
                : "Chargement…"
            }
          />

          {loading && !data ? (
            <div className="p-4 flex flex-col gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-[76px] rounded-sm" />
              ))}
            </div>
          ) : error && !data ? (
            <ErrorState message={error} />
          ) : (
            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
              {showSos && sosAlerts.map((s) => <SosItem key={s.id} alert={s} onLocate={() => flyTo([s.lat, s.lng])} />)}

              {shownTrips.length === 0 && !(showSos && sosAlerts.length > 0) ? (
                <EmptyState
                  icon={filter === "sos" ? Siren : MapIcon}
                  title={filter === "sos" ? "Aucune alerte SOS" : "Aucun trajet à suivre"}
                  description={
                    filter === "sos"
                      ? "Personne n’a déclenché d’alerte."
                      : "Les trajets ouverts et en route apparaîtront ici."
                  }
                />
              ) : (
                shownTrips.map((t) => (
                  <TripItem key={t.id} trip={t} selected={selectedId === t.id} onSelect={() => selectTrip(t)} />
                ))
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function SosItem({ alert, onLocate }: { alert: MapSosAlertItem; onLocate: () => void }) {
  const seen = since(alert.triggered_at);
  return (
    <div className="rounded-sm border border-danger/30 bg-danger-surface p-3 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-danger">
            <Siren size={15} aria-hidden="true" /> Alerte SOS
          </div>
          <div className="text-sm text-ink-primary mt-0.5 truncate">
            {alert.user_name} · <span className="tabular">{alert.user_phone}</span>
          </div>
          {seen && <div className="text-xs text-ink-secondary mt-0.5">Déclenchée {seen.label}</div>}
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={onLocate}>
          <MapPin size={14} aria-hidden="true" /> Voir sur la carte
        </Button>
        <Link
          to={`/moderation?alerte=${alert.id}`}
          className="inline-flex items-center gap-1 h-8 px-3 rounded-sm bg-danger text-white text-[13px] font-medium hover:bg-danger-hover"
        >
          Traiter <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function TripItem({ trip: t, selected, onSelect }: { trip: MapTripItem; selected: boolean; onSelect: () => void }) {
  const live = isLive(t);
  const seen = since(t.location_updated_at);
  const stale = live && (!seen || seen.minutes >= STALE_MINUTES);
  const stops = stopsLabel(t);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "w-full text-left rounded-sm border p-3 transition-colors",
        selected ? "border-primary bg-primary-surface/60" : "border-line bg-surface hover:border-line-strong hover:bg-bg/60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-ink-primary leading-snug">
          {t.origin_name} <span className="text-ink-muted font-normal">→</span> {t.destination_name}
        </span>
        {tripStatusBadge(t)}
      </div>

      {stops && (
        <div className="text-xs text-ink-muted mt-1 flex items-center gap-1 truncate">
          <MapPin size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">Par {stops}</span>
        </div>
      )}

      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-1 min-w-0">
          <Car size={13} className="shrink-0" aria-hidden="true" />
          <span className="truncate">
            {t.driver?.full_name ?? "Chauffeur"}
            {t.vehicle ? ` · ${t.vehicle.plate_number}` : ""}
          </span>
        </span>
        <span className="tabular text-ink-primary font-medium whitespace-nowrap">
          {t.seats_available} pl. · {formatXof(t.price_per_seat)}
        </span>
      </div>

      {live ? (
        <div className={cn("mt-1.5 flex items-center gap-1 text-xs", stale ? "text-warning font-medium" : "text-ink-muted")}>
          <Clock size={12} aria-hidden="true" />
          {!seen ? "Aucune position reçue" : stale ? `Dernière position ${seen.label}` : `Position reçue ${seen.label}`}
        </div>
      ) : (
        t.scheduled_at && (
          <div className="mt-1.5 flex items-center gap-1 text-xs text-ink-muted">
            <Clock size={12} aria-hidden="true" />
            Départ {DEPARTURE.format(new Date(t.scheduled_at))}
          </div>
        )
      )}
    </button>
  );
}
