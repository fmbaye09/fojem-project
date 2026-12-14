import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Card } from "./Card";
import { cn } from "../../lib/utils";

interface Props {
  label: string;
  value: string | number;
  icon: LucideIcon;
  /**
   * `attention` : quelque chose attend une action (orange).
   * `urgent` : une personne est peut-être en danger (rouge, réservé aux SOS).
   */
  tone?: "default" | "attention" | "urgent";
  hint?: string;
  /** Page où traiter ou détailler ce chiffre. */
  to?: string;
  /** Détail sous la valeur (jauge, répartition). */
  children?: ReactNode;
}

/** Une carte = une question précise, une réponse immédiate. Pas de métrique décorative. */
export function StatTile({ label, value, icon: Icon, tone = "default", hint, to, children }: Props) {
  const body = (
    <>
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            "hidden sm:flex w-8 h-8 rounded-sm items-center justify-center shrink-0",
            tone === "urgent"
              ? "bg-danger-surface text-danger"
              : tone === "attention"
                ? "bg-warning-surface text-warning"
                : "bg-primary-surface text-primary",
          )}
        >
          <Icon size={16} strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="text-sm text-ink-secondary leading-tight">{label}</span>
        {to && (
          <ArrowUpRight
            size={16}
            className="ml-auto text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        )}
      </div>
      <div
        className={cn(
          "tabular text-[26px] sm:text-[30px] leading-none font-semibold tracking-[-0.02em]",
          tone === "urgent" ? "text-danger" : tone === "attention" ? "text-warning" : "text-ink-primary",
        )}
      >
        {value}
      </div>
      {children}
      {hint && <div className="text-[13px] text-ink-muted -mt-1">{hint}</div>}
    </>
  );

  if (to) {
    return (
      <Link to={to} className="group block rounded-md">
        <Card className="p-4 sm:p-5 flex flex-col gap-4 h-full transition-colors group-hover:border-line-strong">{body}</Card>
      </Link>
    );
  }
  return <Card className="p-4 sm:p-5 flex flex-col gap-4 h-full">{body}</Card>;
}
