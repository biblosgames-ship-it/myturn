export const GLOBAL_ADMIN_EMAILS = [
  'admin@myturn.app',
  'miturno.me@gmail.com',
  'carlossbl017@gmail.com',
] as const;

/**
 * Checks whether an email belongs to a global SaaS SuperAdmin.
 */
export function isGlobalAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (GLOBAL_ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase().trim());
}
