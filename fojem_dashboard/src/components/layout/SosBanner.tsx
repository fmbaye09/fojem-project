import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Siren } from "lucide-react";
import { useAuthStore } from "../../store/useAuthStore";
import { useSosWatch } from "../../store/useSosWatch";

/**
 * Bandeau rouge sur toutes les pages tant qu'une alerte SOS est ouverte.
 * Démarre aussi la surveillance (son à chaque nouvelle alerte). Seule la
 * pastille bat, le texte reste fixe et lisible.
 */
export function SosBanner() {
  const canView = useAuthStore((s) => s.hasPermission("sos_alerts", "view"));
  const start = useSosWatch((s) => s.start);
  const openCount = useSosWatch((s) => s.openCount);
  const latest = useSosWatch((s) => s.latest);

  useEffect(() => (canView ? start() : undefined), [canView, start]);

  if (!canView || openCount === 0) return null;
  const first = latest[0];

  return (
    <Link
      to="/moderation"
      role="alert"
      className="group flex items-center gap-3 bg-danger text-white px-4 sm:px-6 lg:px-10 py-3 text-sm font-medium hover:bg-danger-hover transition-colors"
    >
      <span className="relative flex w-7 h-7 items-center justify-center shrink-0">
        <span className="absolute inset-0 rounded-full bg-white/25 motion-safe:animate-ping" aria-hidden="true" />
        <Siren size={18} className="relative" />
      </span>
      <span className="flex-1 truncate">
        {openCount === 1 ? "1 alerte SOS ouverte" : `${openCount} alertes SOS ouvertes`}
        {first?.user && (
          <span className="font-normal text-white/85">
            {" "}
            · {first.user.full_name} ({first.role === "driver" ? "chauffeur" : "passager"})
          </span>
        )}
      </span>
      <span className="shrink-0 inline-flex items-center gap-1.5">
        Traiter
        <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
