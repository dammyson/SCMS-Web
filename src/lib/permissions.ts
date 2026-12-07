import type { Role } from "@/types/domain";

// Spec §19. The UI hides what a role can't do; the mock server enforces the same table and
// returns 403 so the UI's inline "You don't have permission…" path is exercised too.
export type Action =
  | "content.edit" // create/edit stories & drafts
  | "approval.decide" // approve / reject / request changes (never own work)
  | "publish.manage" // schedule / publish / retry / reconcile / cancel / correction
  | "publish.pause" // pause all / per-account
  | "admin.sources"
  | "admin.accounts"
  | "admin.users"
  | "admin.automation"
  | "admin.brand"
  | "reporting.view";

const TABLE: Record<Action, Role[]> = {
  "content.edit": ["owner", "editor", "approver"],
  "approval.decide": ["owner", "approver"],
  "publish.manage": ["owner", "approver"],
  "publish.pause": ["owner", "approver"],
  "admin.sources": ["owner"],
  "admin.accounts": ["owner"],
  "admin.users": ["owner"],
  "admin.automation": ["owner"],
  "admin.brand": ["owner"],
  "reporting.view": ["owner", "editor", "approver", "analyst"],
};

export function can(role: Role | undefined, action: Action): boolean {
  return !!role && TABLE[action].includes(role);
}

/** Approvers can't approve their own work, whatever their role. */
export function canDecideOn(role: Role | undefined, userId: string | undefined, submittedBy: string): boolean {
  return can(role, "approval.decide") && !!userId && userId !== submittedBy;
}

export const isReadOnly = (role: Role | undefined) => role === "analyst";
