import { Menu } from "lucide-react";
import { Wordmark } from "../brand/Brand";

/** Barre du haut des petits écrans : ouvre le menu latéral en tiroir. */
export function Topbar({ onMenu }: { onMenu: () => void }) {
  return (
    <header className="lg:hidden sticky top-0 z-20 h-14 bg-primary flex items-center gap-3 px-3 shrink-0">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Ouvrir le menu"
        className="w-10 h-10 rounded-sm flex items-center justify-center text-white hover:bg-white/10"
      >
        <Menu size={20} />
      </button>
      <Wordmark height={18} tone="light" />
      <span className="text-[12px] font-medium text-white/65 mt-0.5">Admin</span>
    </header>
  );
}
