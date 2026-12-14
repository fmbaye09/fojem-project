import {
  LayoutDashboard,
  Map,
  Route,
  Users,
  Wallet,
  ShieldAlert,
  BarChart3,
  Settings,
  FlaskConical,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Groupe du menu latéral. */
  section: NavSection;
  end?: boolean;
  /** Ressource RBAC à posséder (action "view") pour voir cet item. undefined = toujours visible. */
  resource?: string;
  /** Outil de développement : absent du dashboard de production. */
  devOnly?: boolean;
}

export type NavSection = "Pilotage" | "Opérations" | "Réglages";

export const NAV_SECTIONS: NavSection[] = ["Pilotage", "Opérations", "Réglages"];

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Vue d’ensemble", icon: LayoutDashboard, section: "Pilotage", end: true },
  { to: "/map", label: "Carte en direct", icon: Map, section: "Pilotage" },
  { to: "/stats", label: "Statistiques", icon: BarChart3, section: "Pilotage" },
  { to: "/trips", label: "Trajets", icon: Route, section: "Opérations", resource: "trips" },
  { to: "/users", label: "Utilisateurs", icon: Users, section: "Opérations", resource: "users" },
  { to: "/moderation", label: "SOS et litiges", icon: ShieldAlert, section: "Opérations", resource: "sos_alerts" },
  { to: "/finance", label: "Finance", icon: Wallet, section: "Opérations", resource: "transactions" },
  { to: "/administration", label: "Administration", icon: Settings, section: "Réglages", resource: "admin_users" },
  {
    to: "/simulator",
    label: "Simulateur",
    icon: FlaskConical,
    section: "Réglages",
    resource: "simulator",
    devOnly: true,
  },
];

/** Le simulateur ne sert qu'avec le backend local (npm run dev), sauf VITE_ENABLE_SIMULATOR=true. */
export const SIMULATOR_UI = import.meta.env.DEV || import.meta.env.VITE_ENABLE_SIMULATOR === "true";
