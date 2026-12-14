import { AlertTriangle } from "lucide-react";

/** Message d'erreur honnête et lisible — jamais de stack trace technique affichée. */
export function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-14 px-6 text-center" role="alert">
      <span className="w-11 h-11 rounded-full bg-danger-surface text-danger flex items-center justify-center mb-2">
        <AlertTriangle size={20} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-ink-primary">Impossible d’afficher ces données</p>
      <p className="text-[13px] text-ink-secondary max-w-sm">{message}</p>
    </div>
  );
}
