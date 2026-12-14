import { NavLink } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { useAuthStore } from "../../store/useAuthStore";
import { NAV_ITEMS, NAV_SECTIONS, SIMULATOR_UI } from "../../config/nav";
import { useSosWatch } from "../../store/useSosWatch";
import { Wordmark } from "../brand/Brand";
import { initialsOf, roleLabel } from "../../lib/labels";

/**
 * Menu latéral indigo, aux couleurs du logo. Fixe sur grand écran ; sur
 * tablette et téléphone il s'ouvre en tiroir par-dessus la page.
 */
export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Sélectionne `permissions` (pas la méthode `hasPermission`, dont la
  // référence ne change jamais) pour que ce composant se re-rende bien
  // quand les permissions arrivent après coup (ex. juste après le login),
  // sans quoi les rubriques restreintes restaient invisibles jusqu'au
  // prochain rechargement complet de la page.
  const permissions = useAuthStore((s) => s.permissions);
  const admin = useAuthStore((s) => s.admin);
  const logout = useAuthStore((s) => s.logout);
  const sosOpen = useSosWatch((s) => s.openCount);
  const items = NAV_ITEMS.filter(
    (item) =>
      (!item.devOnly || SIMULATOR_UI) &&
      (!item.resource ||
        permissions.some((p) => (p.resource === item.resource || p.resource === "*") && p.action === "view")),
  );

  return (
    <>
      {/* Voile derrière le tiroir (petits écrans seulement). */}
      <div
        className={cn(
          "fixed inset-0 z-30 bg-ink-primary/45 transition-opacity lg:hidden",
          open ? "opacity-100" : "opacity-0 pointer-events-none",
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-[256px] bg-primary text-white flex flex-col",
          "transition-transform duration-200 ease-out motion-reduce:transition-none",
          open ? "translate-x-0" : "-translate-x-full",
          "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:shrink-0",
        )}
        aria-label="Menu principal"
      >
        <div className="h-[72px] flex items-center gap-3 px-6 shrink-0">
          <Wordmark height={22} tone="light" />
          <span className="text-[12px] font-medium text-white/65 mt-1">Admin</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le menu"
            className="ml-auto -mr-2 w-9 h-9 rounded-sm flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 flex flex-col gap-5">
          {NAV_SECTIONS.map((section) => {
            const sectionItems = items.filter((i) => i.section === section);
            if (sectionItems.length === 0) return null;
            return (
              <div key={section} className="flex flex-col gap-0.5">
                <p className="px-3 pb-1.5 text-[12px] font-medium text-white/55">{section}</p>
                {sectionItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        "relative flex items-center gap-3 h-10 rounded-sm px-3 text-[14px] transition-colors duration-150",
                        isActive
                          ? "bg-white/[0.12] text-white font-medium"
                          : "text-white/75 hover:bg-white/[0.07] hover:text-white",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-citron"
                            aria-hidden="true"
                          />
                        )}
                        <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.9} className="shrink-0" />
                        <span className="truncate">{item.label}</span>
                        {item.to === "/moderation" && sosOpen > 0 && (
                          <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-danger text-white text-xs font-semibold flex items-center justify-center tabular">
                            {sosOpen}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 px-3 pb-4 pt-3 border-t border-white/10 flex flex-col gap-3">
          <p className="px-3 flex items-center gap-2 text-[12px] text-white/60">
            <span className="w-1.5 h-1.5 rounded-full bg-citron shrink-0" aria-hidden="true" />
            Données actualisées toutes les 15 s
          </p>
          {admin && (
            <div className="flex items-center gap-3 rounded-sm bg-white/[0.07] pl-3 pr-1.5 py-2">
              <span className="w-9 h-9 rounded-full bg-citron text-primary text-[13px] font-semibold flex items-center justify-center shrink-0">
                {initialsOf(admin.full_name)}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-medium truncate">{admin.full_name}</span>
                <span className="block text-[12px] text-white/60 truncate">{roleLabel(admin.role?.name)}</span>
              </span>
              <button
                type="button"
                onClick={logout}
                aria-label="Se déconnecter"
                title="Se déconnecter"
                className="w-9 h-9 rounded-sm flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
              >
                <LogOut size={17} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
