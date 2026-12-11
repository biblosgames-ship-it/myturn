export interface TenantOwnerMeta {
  owner_email?: string | null;
  owner?: string | null;
  professional_name?: string | null;
}

const normalizeText = (v?: string | null) =>
  (v || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export interface StaffSortable {
  id: string;
  name?: string | null;
  email?: string | null;
  access_role?: string | null;
  accessRole?: string | null;
  is_active?: boolean | null;
  isActive?: boolean;
  created_at?: string | null;
}

export function findTitularStaffId<T extends StaffSortable>(
  staffRows: T[],
  tenantMeta?: TenantOwnerMeta | null
): string | null {
  const serviceRows = staffRows.filter(
    (s) => (s.access_role || s.accessRole) !== 'receptionist'
  );
  if (serviceRows.length === 0) return null;

  const ownerEmails = [tenantMeta?.owner_email, tenantMeta?.owner]
    .map((e) => (e || '').toLowerCase().trim())
    .filter((e) => e.includes('@'));

  if (ownerEmails.length > 0) {
    const byEmail = serviceRows.find((s) => {
      const em = (s.email || '').toLowerCase().trim();
      return Boolean(em) && ownerEmails.includes(em);
    });
    if (byEmail) return byEmail.id;
  }

  const ownerName = normalizeText(
    tenantMeta?.professional_name ||
      (tenantMeta?.owner && !tenantMeta.owner.includes('@') ? tenantMeta.owner : '')
  );
  if (ownerName) {
    const exact = serviceRows.find((s) => normalizeText(s.name) === ownerName);
    if (exact) return exact.id;
    const partial = serviceRows.find((s) => {
      const sn = normalizeText(s.name);
      return Boolean(sn) && (sn.includes(ownerName) || ownerName.includes(sn));
    });
    if (partial) return partial.id;
  }

  const byCreated = [...serviceRows].sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    return ta - tb;
  });
  return byCreated[0]?.id || null;
}

export function sortStaffTitularFirst<T extends StaffSortable>(
  staffRows: T[],
  tenantMeta?: TenantOwnerMeta | null
): (T & { isTitular: boolean })[] {
  const titularId = findTitularStaffId(staffRows, tenantMeta);
  return staffRows
    .map((s) => ({
      ...s,
      isTitular: s.id === titularId,
    }))
    .sort((a, b) => {
      const activeA = (a.isActive ?? a.is_active) !== false ? 1 : 0;
      const activeB = (b.isActive ?? b.is_active) !== false ? 1 : 0;
      if (activeA !== activeB) return activeB - activeA;
      if (a.isTitular !== b.isTitular) return a.isTitular ? -1 : 1;
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return ta - tb;
    });
}
