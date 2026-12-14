import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-14 px-6 text-center">
      <span className="w-11 h-11 rounded-full bg-primary-surface text-primary flex items-center justify-center mb-2">
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-ink-primary">{title}</p>
      {description && <p className="text-[13px] text-ink-secondary max-w-sm">{description}</p>}
    </div>
  );
}
