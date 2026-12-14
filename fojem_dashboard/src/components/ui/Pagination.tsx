import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

export function Pagination({
  page,
  lastPage,
  total,
  onChange,
}: {
  page: number;
  lastPage: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (lastPage <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 pt-4">
      <span className="text-[13px] text-ink-muted tabular">
        {total.toLocaleString("fr-FR")} résultat{total > 1 ? "s" : ""}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="w-8 px-0"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="Page précédente"
        >
          <ChevronLeft size={16} />
        </Button>
        <span className="text-[13px] text-ink-secondary tabular min-w-[84px] text-center">
          Page {page} sur {lastPage}
        </span>
        <Button
          variant="secondary"
          size="sm"
          className="w-8 px-0"
          disabled={page >= lastPage}
          onClick={() => onChange(page + 1)}
          aria-label="Page suivante"
        >
          <ChevronRight size={16} />
        </Button>
      </div>
    </div>
  );
}
