// Mirrors the UserRoleName enum in prisma/schema.prisma. Kept as a plain
// TS union (rather than importing the Prisma-generated enum) so auth code
// typechecks even before `prisma generate` has been run, and so it has zero
// risk of drifting silently — if you rename a role in the schema, update it
// here too.

export const USER_ROLES = [
  "ADMIN",
  "FINANCE_MANAGER",
  "FINANCE_ANALYST",
  "OPERATIONS",
  "AUDITOR",
  "VIEWER",
] as const;

export type UserRoleName = (typeof USER_ROLES)[number];

export function isUserRoleName(value: string): value is UserRoleName {
  return (USER_ROLES as readonly string[]).includes(value);
}
