import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Database,
  DollarSign,
  HeartPulse,
  Image,
  LayoutDashboard,
  LayoutTemplate,
  Palette,
  PenLine,
  Rss,
  Send,
  Share2,
  Timer,
  Trophy,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Action } from "@/lib/permissions";

export type CountKey = "news" | "approvals" | "queue";
export interface NavItem {
  key: string;
  label: string;
  to: string;
  icon: LucideIcon;
  count?: CountKey;
  /** Shown only to roles with this permission. */
  needs?: Action;
}
export interface NavGroup {
  name: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    name: "Workspace",
    items: [
      { key: "overview", label: "Overview", to: "/", icon: LayoutDashboard },
      { key: "news", label: "Live News", to: "/news", icon: Rss, count: "news" },
      { key: "stories", label: "Stories", to: "/stories", icon: BookOpen },
      { key: "studio", label: "Content Studio", to: "/studio", icon: PenLine },
    ],
  },
  {
    name: "Publishing",
    items: [
      { key: "approvals", label: "Approvals", to: "/approvals", icon: CheckSquare, count: "approvals" },
      { key: "calendar", label: "Calendar", to: "/calendar", icon: CalendarDays },
      { key: "queue", label: "Publish Queue", to: "/queue", icon: Send, count: "queue" },
      { key: "accounts", label: "Social Accounts", to: "/accounts", icon: Share2 },
    ],
  },
  {
    name: "Assets",
    items: [
      { key: "templates", label: "Templates", to: "/templates", icon: LayoutTemplate },
      { key: "media", label: "Media Library", to: "/media", icon: Image },
      { key: "brand", label: "Brand Settings", to: "/brand", icon: Palette },
    ],
  },
  {
    name: "Administration",
    items: [
      { key: "sources", label: "Sources", to: "/sources", icon: Database },
      { key: "pulls", label: "Pull Schedule", to: "/pulls", icon: Timer },
      { key: "leagues", label: "Sports & Leagues", to: "/leagues", icon: Trophy },
      { key: "automation", label: "Automation", to: "/automation", icon: Zap },
      { key: "users", label: "Users & Roles", to: "/users", icon: Users },
      { key: "activity", label: "Activity Log", to: "/activity", icon: Activity },
    ],
  },
  {
    name: "Reporting",
    items: [
      { key: "analytics", label: "Analytics", to: "/analytics", icon: BarChart3 },
      { key: "health", label: "Integration Health", to: "/health", icon: HeartPulse },
      { key: "usage", label: "Usage & Cost", to: "/usage", icon: DollarSign },
    ],
  },
];

/** Mobile bottom tab bar (< 768 px): the mobile priorities. */
export const MOBILE_TABS: NavItem[] = [
  { key: "overview", label: "Home", to: "/", icon: LayoutDashboard },
  { key: "stories", label: "Stories", to: "/stories", icon: BookOpen },
  { key: "approvals", label: "Approvals", to: "/approvals", icon: CheckSquare, count: "approvals" },
  { key: "queue", label: "Status", to: "/queue", icon: Send, count: "queue" },
];
