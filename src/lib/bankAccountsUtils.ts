import { supabase } from './supabase';

export interface BankAccount {
  id: string;
  bankName: string;
  accountType: string;
  accountNumber: string;
  holderName: string;
  idDocument?: string;
  notes?: string;
}

export const POPULAR_BANK_PRESETS = [
  'Banreservas',
  'Banco Popular',
  'Banco BHD',
  'APAP (Asoc. Popular)',
  'Qik Banco Digital',
  'Scotiabank',
  'Banesco',
  'Banco Santa Cruz',
  'Banco Promerica',
  'Asociación Cibao',
];

export const ACCOUNT_TYPE_OPTIONS = [
  'Cuenta de Ahorros',
  'Cuenta Corriente',
  'Pago Móvil / Billetera',
];

const localStorageKey = (tenantId: string) => `miturno_bank_accounts_${tenantId}`;

export function normalizeBankAccounts(raw: unknown): BankAccount[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `bank-${idx}-${Date.now()}`,
      bankName: typeof item.bankName === 'string' ? item.bankName.trim() : '',
      accountType: typeof item.accountType === 'string' && item.accountType.trim()
        ? item.accountType.trim()
        : 'Cuenta de Ahorros',
      accountNumber: typeof item.accountNumber === 'string' ? item.accountNumber.trim() : '',
      holderName: typeof item.holderName === 'string' ? item.holderName.trim() : '',
      idDocument: typeof item.idDocument === 'string' ? item.idDocument.trim() : '',
      notes: typeof item.notes === 'string' ? item.notes.trim() : '',
    }))
    .filter((acc) => acc.bankName.length > 0 && acc.accountNumber.length > 0);
}

export function getLocalBankAccounts(tenantId: string): BankAccount[] {
  if (!tenantId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(localStorageKey(tenantId));
    if (!raw) return [];
    return normalizeBankAccounts(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function setLocalBankAccounts(tenantId: string, accounts: BankAccount[]): void {
  if (!tenantId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(localStorageKey(tenantId), JSON.stringify(normalizeBankAccounts(accounts)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Merges DB value (when present) with localStorage fallback so accounts always
 * load even before migration v69 is applied in Supabase.
 */
export function resolveBankAccounts(tenantId: string, dbValue: unknown): BankAccount[] {
  const fromDb = normalizeBankAccounts(dbValue);
  if (fromDb.length > 0) {
    setLocalBankAccounts(tenantId, fromDb);
    return fromDb;
  }
  // If DB explicitly returned an array (column exists) and localStorage has items not yet in DB,
  // prefer local only when DB column wasn't present (dbValue === undefined).
  if (dbValue === undefined) {
    return getLocalBankAccounts(tenantId);
  }
  const local = getLocalBankAccounts(tenantId);
  return Array.isArray(dbValue) && dbValue.length === 0 && local.length === 0 ? [] : (fromDb.length > 0 ? fromDb : local);
}

export async function saveBankAccountsForTenant(
  tenantId: string,
  accounts: BankAccount[]
): Promise<{ savedToDb: boolean; accounts: BankAccount[] }> {
  const clean = normalizeBankAccounts(accounts);
  setLocalBankAccounts(tenantId, clean);
  if (!tenantId) return { savedToDb: false, accounts: clean };

  try {
    const { error } = await supabase
      .from('tenants')
      .update({ bank_accounts: clean })
      .eq('id', tenantId);
    if (error) {
      // Column might not exist yet before running migration v69 — local cache still preserves data
      console.warn('No se pudo guardar bank_accounts en Supabase (se guardó localmente):', error.message);
      return { savedToDb: false, accounts: clean };
    }
    return { savedToDb: true, accounts: clean };
  } catch (err) {
    console.warn('Error guardando cuentas bancarias:', err);
    return { savedToDb: false, accounts: clean };
  }
}

export interface BankShareOptions {
  businessName?: string;
  amount?: number | null;
  clientName?: string;
  serviceName?: string;
}

function formatSingleAccountBlock(account: BankAccount): string {
  const lines = [
    `🏦 *${account.bankName}* (${account.accountType || 'Ahorros'})`,
    `• *Cuenta:* ${account.accountNumber}`,
  ];
  if (account.holderName) lines.push(`• *Titular:* ${account.holderName}`);
  if (account.idDocument) lines.push(`• *Cédula / RNC:* ${account.idDocument}`);
  if (account.notes) lines.push(`• *Nota:* ${account.notes}`);
  return lines.join('\n');
}

export function formatBankAccountMessage(account: BankAccount, opts?: BankShareOptions): string {
  const headerParts: string[] = [];
  if (opts?.clientName) {
    headerParts.push(`¡Hola ${opts.clientName}! 👋`);
  } else {
    headerParts.push('¡Hola! 👋');
  }
  headerParts.push(
    opts?.businessName
      ? `Aquí tienes los datos bancarios de *${opts.businessName}* para realizar tu transferencia:`
      : 'Aquí tienes los datos bancarios para realizar tu transferencia:'
  );

  const details: string[] = [];
  if (opts?.serviceName) details.push(`🧾 *Concepto:* ${opts.serviceName}`);
  if (opts?.amount !== null && opts?.amount !== undefined && Number.isFinite(opts.amount) && opts.amount > 0) {
    details.push(`💰 *Monto a transferir:* $${opts.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }

  return [
    headerParts.join(' '),
    details.length > 0 ? details.join('\n') : '',
    formatSingleAccountBlock(account),
    'Cuando realices la transferencia, por favor envíanos el comprobante por aquí. ¡Gracias! 🙏',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function formatAllBankAccountsMessage(accounts: BankAccount[], opts?: BankShareOptions): string {
  if (accounts.length === 1) return formatBankAccountMessage(accounts[0], opts);
  const greeting = opts?.clientName ? `¡Hola ${opts.clientName}! 👋` : '¡Hola! 👋';
  const intro = opts?.businessName
    ? `Aquí tienes nuestras cuentas bancarias en *${opts.businessName}* para realizar tu transferencia:`
    : 'Aquí tienes nuestras cuentas bancarias para realizar tu transferencia:';

  const details: string[] = [];
  if (opts?.serviceName) details.push(`🧾 *Concepto:* ${opts.serviceName}`);
  if (opts?.amount !== null && opts?.amount !== undefined && Number.isFinite(opts.amount) && opts.amount > 0) {
    details.push(`💰 *Monto a transferir:* $${opts.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }

  const blocks = accounts.map((acc) => formatSingleAccountBlock(acc)).join('\n\n');

  return [
    `${greeting} ${intro}`,
    details.length > 0 ? details.join('\n') : '',
    blocks,
    'Cuando realices la transferencia, por favor envíanos el comprobante por aquí. ¡Gracias! 🙏',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function formatCompactBankAccountsList(accounts: BankAccount[]): string {
  return accounts.map((acc) => formatSingleAccountBlock(acc)).join('\n\n');
}

export function openWhatsAppWithText(text: string, phone?: string | null): void {
  const encoded = encodeURIComponent(text);
  const cleanDigits = (phone || '').replace(/\D/g, '');
  const url = cleanDigits.length >= 7
    ? `https://wa.me/${cleanDigits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function copyOrShareText(text: string, mode: 'copy' | 'share', title = 'Datos para transferencia'): Promise<'shared' | 'copied'> {
  if (mode === 'share' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // User cancelled or share failed — fall through to clipboard copy
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  }
  return 'copied';
}
