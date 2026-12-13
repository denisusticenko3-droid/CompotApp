export const ADMIN_USERNAMES = ["Dev", "Ntytrl", "Dahcik228"];

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@+/, "").toLowerCase();
}

export function isAdminUsername(value: string | null | undefined): boolean {
  return Boolean(value && ADMIN_USERNAMES.some((name) => name.toLowerCase() === normalizeUsername(value)));
}
