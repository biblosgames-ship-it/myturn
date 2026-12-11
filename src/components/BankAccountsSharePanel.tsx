import React, { useState } from 'react';
import { Landmark, Copy, Check, Share2, MessageCircle, Plus, Trash2 } from 'lucide-react';
import {
  ACCOUNT_TYPE_OPTIONS,
  BankAccount,
  POPULAR_BANK_PRESETS,
  copyOrShareText,
  formatAllBankAccountsMessage,
  formatBankAccountMessage,
  openWhatsAppWithText,
  saveBankAccountsForTenant,
} from '../lib/bankAccountsUtils';

interface BankAccountsSharePanelProps {
  tenantId: string;
  businessName?: string;
  accounts: BankAccount[];
  onAccountsChange: (next: BankAccount[]) => void;
  amount?: number | null;
  clientName?: string;
  clientPhone?: string | null;
  serviceName?: string;
  allowInlineAdd?: boolean;
}

export const BankAccountsSharePanel: React.FC<BankAccountsSharePanelProps> = ({
  tenantId,
  businessName,
  accounts,
  onAccountsChange,
  amount,
  clientName,
  clientPhone,
  serviceName,
  allowInlineAdd = true,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [draft, setDraft] = useState({
    bankName: 'Banreservas',
    accountType: 'Cuenta de Ahorros',
    accountNumber: '',
    holderName: '',
    idDocument: '',
  });

  const shareOpts = { businessName, amount, clientName, serviceName };

  const flashCopied = (key: string) => {
    setCopiedId(key);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const handleCopyOne = async (account: BankAccount) => {
    const text = formatBankAccountMessage(account, shareOpts);
    await copyOrShareText(text, 'copy');
    flashCopied(account.id);
  };

  const handleShareOne = async (account: BankAccount) => {
    const text = formatBankAccountMessage(account, shareOpts);
    const res = await copyOrShareText(text, 'share', `Datos bancarios - ${businessName || 'Mi Turno'}`);
    if (res === 'copied') flashCopied(account.id);
  };

  const handleWhatsAppOne = (account: BankAccount) => {
    const text = formatBankAccountMessage(account, shareOpts);
    openWhatsAppWithText(text, clientPhone);
  };

  const handleCopyAll = async () => {
    const text = formatAllBankAccountsMessage(accounts, shareOpts);
    await copyOrShareText(text, 'copy');
    flashCopied('ALL');
  };

  const handleWhatsAppAll = () => {
    const text = formatAllBankAccountsMessage(accounts, shareOpts);
    openWhatsAppWithText(text, clientPhone);
  };

  const handleShareAll = async () => {
    const text = formatAllBankAccountsMessage(accounts, shareOpts);
    const res = await copyOrShareText(text, 'share', `Cuentas bancarias - ${businessName || 'Mi Turno'}`);
    if (res === 'copied') flashCopied('ALL');
  };

  const handleQuickAdd = async () => {
    if (!draft.bankName.trim() || !draft.accountNumber.trim()) {
      alert('Ingresa el nombre del banco y el número de cuenta.');
      return;
    }
    setIsSaving(true);
    try {
      const next: BankAccount[] = [
        ...accounts,
        {
          id: `bank-${Date.now()}`,
          bankName: draft.bankName.trim(),
          accountType: draft.accountType.trim() || 'Cuenta de Ahorros',
          accountNumber: draft.accountNumber.trim(),
          holderName: draft.holderName.trim(),
          idDocument: draft.idDocument.trim(),
        },
      ];
      const { accounts: saved } = await saveBankAccountsForTenant(tenantId, next);
      onAccountsChange(saved);
      setDraft({
        bankName: 'Banreservas',
        accountType: 'Cuenta de Ahorros',
        accountNumber: '',
        holderName: '',
        idDocument: '',
      });
      setShowAddForm(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteQuick = async (id: string) => {
    if (!window.confirm('¿Eliminar esta cuenta bancaria?')) return;
    const next = accounts.filter((a) => a.id !== id);
    const { accounts: saved } = await saveBankAccountsForTenant(tenantId, next);
    onAccountsChange(saved);
  };

  return (
    <div
      style={{
        background: 'rgba(16, 185, 129, 0.06)',
        border: '1px solid rgba(16, 185, 129, 0.32)',
        borderRadius: 'var(--radius-md)',
        padding: '0.85rem',
        marginBottom: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#10b981', fontWeight: 800, fontSize: '0.82rem' }}>
          <Landmark size={16} />
          <span>Compartir Cuenta Bancaria</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          {accounts.length > 1 && (
            <>
              <button
                type="button"
                onClick={handleWhatsAppAll}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  padding: '0.3rem 0.55rem',
                  borderRadius: '999px',
                  border: '1px solid rgba(34,197,94,0.45)',
                  background: 'rgba(34,197,94,0.14)',
                  color: '#4ade80',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <MessageCircle size={12} /> Enviar todas
              </button>
              <button
                type="button"
                onClick={handleCopyAll}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  padding: '0.3rem 0.55rem',
                  borderRadius: '999px',
                  border: '1px solid var(--border)',
                  background: 'var(--background)',
                  color: 'var(--text)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {copiedId === 'ALL' ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                {copiedId === 'ALL' ? 'Copiadas' : 'Copiar todas'}
              </button>
              <button
                type="button"
                onClick={handleShareAll}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  padding: '0.3rem 0.5rem',
                  borderRadius: '999px',
                  border: '1px solid var(--border)',
                  background: 'var(--background)',
                  color: 'var(--text)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                title="Compartir todas"
              >
                <Share2 size={12} />
              </button>
            </>
          )}
          {allowInlineAdd && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                padding: '0.3rem 0.55rem',
                borderRadius: '999px',
                border: '1px solid rgba(245,158,11,0.4)',
                background: 'rgba(245,158,11,0.1)',
                color: 'var(--primary)',
                fontSize: '0.7rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              <Plus size={12} /> {showAddForm ? 'Cerrar' : 'Agregar'}
            </button>
          )}
        </div>
      </div>

      {accounts.length === 0 && !showAddForm && (
        <div
          style={{
            padding: '0.65rem 0.75rem',
            borderRadius: '8px',
            background: 'rgba(255,255,255,0.03)',
            border: '1px dashed var(--border)',
            fontSize: '0.76rem',
            color: 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.6rem',
            flexWrap: 'wrap',
          }}
        >
          <span>Aún no has guardado cuentas bancarias. Agrégala una vez y compártela con 1 toque al cobrar.</span>
          {allowInlineAdd && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="btn btn-primary"
              style={{ padding: '0.35rem 0.7rem', fontSize: '0.73rem', fontWeight: 800 }}
            >
              + Agregar Cuenta
            </button>
          )}
        </div>
      )}

      {accounts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {accounts.map((acc) => {
            const isCopied = copiedId === acc.id;
            return (
              <div
                key={acc.id}
                style={{
                  background: 'var(--background)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '0.65rem 0.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text)' }}>
                      {acc.bankName}{' '}
                      <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                        • {acc.accountType}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '0.02em', marginTop: '0.1rem' }}>
                      {acc.accountNumber}
                    </div>
                    {(acc.holderName || acc.idDocument) && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                        {acc.holderName}
                        {acc.holderName && acc.idDocument ? ' • ' : ''}
                        {acc.idDocument ? `Doc: ${acc.idDocument}` : ''}
                      </div>
                    )}
                  </div>
                  {allowInlineAdd && (
                    <button
                      type="button"
                      onClick={() => handleDeleteQuick(acc.id)}
                      title="Eliminar cuenta"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '0.15rem',
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppOne(acc)}
                    style={{
                      flex: 1,
                      minWidth: '105px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem',
                      padding: '0.45rem 0.6rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(34,197,94,0.45)',
                      background: 'rgba(34,197,94,0.14)',
                      color: '#4ade80',
                      fontWeight: 800,
                      fontSize: '0.74rem',
                      cursor: 'pointer',
                    }}
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyOne(acc)}
                    style={{
                      flex: 1,
                      minWidth: '90px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem',
                      padding: '0.45rem 0.6rem',
                      borderRadius: '8px',
                      border: isCopied ? '1px solid #10b981' : '1px solid var(--border)',
                      background: isCopied ? 'rgba(16,185,129,0.16)' : 'var(--surface)',
                      color: isCopied ? '#10b981' : 'var(--text)',
                      fontWeight: 800,
                      fontSize: '0.74rem',
                      cursor: 'pointer',
                    }}
                  >
                    {isCopied ? <Check size={14} /> : <Copy size={14} />}
                    {isCopied ? '¡Copiada!' : 'Copiar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareOne(acc)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.3rem',
                      padding: '0.45rem 0.65rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontWeight: 800,
                      fontSize: '0.74rem',
                      cursor: 'pointer',
                    }}
                    title="Compartir datos"
                  >
                    <Share2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAddForm && (
        <div
          style={{
            background: 'var(--background)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '0.75rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>
            Nueva Cuenta Bancaria
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            <div>
              <label style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                BANCO
              </label>
              <input
                list="miturno-bank-presets-inline"
                value={draft.bankName}
                onChange={(e) => setDraft({ ...draft, bankName: e.target.value })}
                placeholder="Ej: Banreservas"
                className="input"
                style={{ width: '100%', padding: '0.45rem 0.55rem', fontSize: '0.78rem' }}
              />
              <datalist id="miturno-bank-presets-inline">
                {POPULAR_BANK_PRESETS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
            <div>
              <label style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                TIPO DE CUENTA
              </label>
              <select
                value={draft.accountType}
                onChange={(e) => setDraft({ ...draft, accountType: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.5rem',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                  fontSize: '0.78rem',
                }}
              >
                {ACCOUNT_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
              NÚMERO DE CUENTA *
            </label>
            <input
              type="text"
              value={draft.accountNumber}
              onChange={(e) => setDraft({ ...draft, accountNumber: e.target.value })}
              placeholder="Ej: 960-123456-7"
              className="input"
              style={{ width: '100%', padding: '0.45rem 0.55rem', fontSize: '0.8rem' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            <div>
              <label style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                TITULAR
              </label>
              <input
                type="text"
                value={draft.holderName}
                onChange={(e) => setDraft({ ...draft, holderName: e.target.value })}
                placeholder="Nombre completo"
                className="input"
                style={{ width: '100%', padding: '0.45rem 0.55rem', fontSize: '0.78rem' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                CÉDULA / RNC (OPC.)
              </label>
              <input
                type="text"
                value={draft.idDocument}
                onChange={(e) => setDraft({ ...draft, idDocument: e.target.value })}
                placeholder="001-0000000-0"
                className="input"
                style={{ width: '100%', padding: '0.45rem 0.55rem', fontSize: '0.78rem' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.2rem' }}>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="btn btn-outline"
              style={{ flex: 1, padding: '0.45rem', fontSize: '0.75rem' }}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={isSaving}
              className="btn btn-primary"
              style={{ flex: 2, padding: '0.45rem', fontSize: '0.75rem', fontWeight: 800 }}
            >
              {isSaving ? 'Guardando...' : 'Guardar Cuenta'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
