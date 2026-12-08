import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { AppShell } from "./AppShell";
import { RequireAuth, RequirePending2fa } from "./guards";
import { RouteError } from "./RouteError";

export interface RouteHandle {
  /** Sidebar key to highlight. */
  nav?: string;
  title?: string;
  /** Pages that draw their own mobile header (approvals inbox, review, status). */
  mobileChrome?: "custom";
}

const placeholder = (key: string, title: string): RouteObject => ({
  path: key,
  handle: { nav: key, title } satisfies RouteHandle,
  lazy: () => import("@/features/placeholders/PlaceholderPage"),
});

export const routes: RouteObject[] = [
  { path: "/login", lazy: () => import("@/features/auth/LoginPage"), errorElement: <RouteError /> },
  { path: "/forgot", lazy: () => import("@/features/auth/ForgotPage"), errorElement: <RouteError /> },
  { path: "/register/*", lazy: () => import("@/features/auth/RegisterPage"), errorElement: <RouteError /> },
  {
    path: "/verify",
    element: <RequirePending2fa />,
    errorElement: <RouteError />,
    children: [{ index: true, lazy: () => import("@/features/auth/VerifyPage") }],
  },
  {
    path: "/render/:template",
    lazy: () => import("@/features/templates/RenderPage"),
    errorElement: <RouteError />,
  },
  {
    path: "/",
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        errorElement: <RouteError inShell />,
        children: [
          {
            index: true,
            handle: { nav: "overview", title: "Overview" },
            lazy: () => import("@/features/overview/OverviewPage"),
          },
          {
            path: "news",
            handle: { nav: "news", title: "Live News" },
            lazy: () => import("@/features/live-news/LiveNewsPage"),
          },
          {
            path: "stories",
            handle: { nav: "stories", title: "Stories" },
            lazy: () => import("@/features/stories/StoriesPage"),
          },
          {
            path: "stories/:id",
            handle: { nav: "stories", title: "Story" },
            lazy: () => import("@/features/stories/StoryPage"),
          },
          {
            path: "studio",
            handle: { nav: "studio", title: "Content Studio" },
            lazy: () => import("@/features/studio/StudioIndex"),
          },
          {
            path: "studio/new",
            handle: { nav: "studio", title: "Compose" },
            lazy: () => import("@/features/studio/StudioNew"),
          },
          {
            path: "studio/:draftId",
            handle: { nav: "studio", title: "Content Studio" },
            lazy: () => import("@/features/studio/StudioPage"),
          },
          {
            path: "approvals",
            handle: { nav: "approvals", title: "Approvals", mobileChrome: "custom" },
            lazy: () => import("@/features/approvals/ApprovalsPage"),
          },
          {
            path: "approvals/:id",
            handle: { nav: "approvals", title: "Approvals", mobileChrome: "custom" },
            lazy: () => import("@/features/approvals/ApprovalsPage"),
          },
          {
            path: "calendar",
            handle: { nav: "calendar", title: "Calendar" },
            lazy: () => import("@/features/calendar/CalendarPage"),
          },
          {
            path: "queue",
            handle: { nav: "queue", title: "Publish Queue", mobileChrome: "custom" },
            lazy: () => import("@/features/queue/QueuePage"),
          },
          {
            path: "accounts",
            handle: { nav: "accounts", title: "Social Accounts" },
            lazy: () => import("@/features/accounts/AccountsPage"),
          },
          {
            path: "sources",
            handle: { nav: "sources", title: "Sources" },
            lazy: () => import("@/features/sources/SourcesPage"),
          },
          { path: "settings", element: <Navigate to="/settings/profile" replace /> },
          {
            path: "settings/:tab",
            handle: { nav: "settings", title: "Settings" },
            lazy: () => import("@/features/settings/SettingsPage"),
          },
          {
            path: "notifications",
            handle: { nav: "notifications", title: "Notifications" },
            lazy: () => import("@/features/notifications/NotificationsPage"),
          },
          {
            path: "templates",
            handle: { nav: "templates", title: "Templates" },
            lazy: () => import("@/features/templates/TemplatesPage"),
          },
          {
            path: "media",
            handle: { nav: "media", title: "Media Library" },
            lazy: () => import("@/features/media/MediaLibraryPage"),
          },
          {
            path: "brand",
            handle: { nav: "brand", title: "Brand Settings" },
            lazy: () => import("@/features/brand/BrandSettingsPage"),
          },
          {
            path: "leagues",
            handle: { nav: "leagues", title: "Sports & Leagues" },
            lazy: () => import("@/features/leagues/SportsLeaguesPage"),
          },
          {
            path: "automation",
            handle: { nav: "automation", title: "Automation" },
            lazy: () => import("@/features/automation/AutomationPage"),
          },
          {
            path: "users",
            handle: { nav: "users", title: "Users & Roles" },
            lazy: () => import("@/features/users/UsersPage"),
          },
          placeholder("activity", "Activity Log"),
          placeholder("analytics", "Analytics"),
          placeholder("health", "Integration Health"),
          placeholder("usage", "Usage & Cost"),
          {
            path: "dev/components",
            handle: { title: "Components" },
            lazy: () => import("@/features/dev/ComponentsPage"),
          },
          {
            path: "*",
            handle: { title: "Not found" },
            lazy: () => import("@/features/placeholders/NotFoundPage"),
          },
        ],
      },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes, { future: { v7_relativeSplatPath: true } });
