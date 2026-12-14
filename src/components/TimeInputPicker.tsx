import React from 'react';
import { TimeFormat, parseTimeTo24h } from '../lib/scheduleUtils';

interface TimeInputPickerProps {
  value: string; // canonical 24h "HH:MM" or ""
  onChange: (value24h: string) => void;
  format: TimeFormat;
  disabled?: boolean;
  allowEmpty?: boolean;
  compact?: boolean;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const BASE_MINUTES = ['00', '15', '30', '45'];

export const TimeInputPicker: React.FC<TimeInputPickerProps> = ({
  value,
  onChange,
  format,
  disabled = false,
  allowEmpty = false,
  compact = false,
}) => {
  const canonical = parseTimeTo24h(value);

  if (format === '24h') {
    return (
      <input
        type="time"
        disabled={disabled}
        value={canonical}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: compact ? '96px' : '100%',
          padding: compact ? '0.32rem 0.45rem' : '0.5rem',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border)',
          background: 'var(--background)',
          color: 'var(--text)',
          fontSize: compact ? '0.8rem' : '0.88rem',
          fontWeight: 700,
          opacity: disabled ? 0.5 : 1,
        }}
      />
    );
  }

  // 12-hour interactive picker (Hour + Minute + AM/PM) — works identically on every browser/OS
  const match = canonical.match(/^(\d{2}):(\d{2})$/);
  const hasVal = Boolean(match);
  const h24 = match ? parseInt(match[1], 10) : 9;
  const mins = match ? match[2] : '00';
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

  const minuteOptions = BASE_MINUTES.includes(mins)
    ? BASE_MINUTES
    : [...BASE_MINUTES, mins].sort();

  const emit = (nextH12: number, nextMin: string, nextPeriod: 'AM' | 'PM') => {
    let outH = nextH12 % 12;
    if (nextPeriod === 'PM') outH += 12;
    onChange(`${String(outH).padStart(2, '0')}:${nextMin}`);
  };

  if (allowEmpty && !hasVal) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange('18:00')}
        style={{
          padding: compact ? '0.32rem 0.55rem' : '0.5rem 0.75rem',
          borderRadius: 'var(--radius-sm)',
          border: '1px dashed var(--border)',
          background: 'var(--surface-hover)',
          color: 'var(--text-muted)',
          fontSize: compact ? '0.72rem' : '0.8rem',
          fontWeight: 700,
          cursor: disabled ? 'not-allowed' : 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        + Definir hora
      </button>
    );
  }

  const selectStyle: React.CSSProperties = {
    padding: compact ? '0.28rem 0.25rem' : '0.48rem 0.35rem',
    borderRadius: '6px',
    border: '1px solid var(--border)',
    background: 'var(--background)',
    color: 'var(--text)',
    fontSize: compact ? '0.76rem' : '0.85rem',
    fontWeight: 800,
    cursor: disabled ? 'not-allowed' : 'pointer',
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', opacity: disabled ? 0.5 : 1, width: compact ? 'auto' : '100%' }}>
      <select
        disabled={disabled}
        value={h12}
        onChange={(e) => emit(Number(e.target.value), mins, period)}
        style={{ ...selectStyle, flex: compact ? undefined : 1 }}
        aria-label="Hora"
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span style={{ fontWeight: 900, fontSize: '0.78rem', color: 'var(--text-muted)' }}>:</span>
      <select
        disabled={disabled}
        value={mins}
        onChange={(e) => emit(h12, e.target.value, period)}
        style={{ ...selectStyle, flex: compact ? undefined : 1 }}
        aria-label="Minutos"
      >
        {minuteOptions.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={disabled}
        onClick={() => emit(h12, mins, period === 'AM' ? 'PM' : 'AM')}
        style={{
          padding: compact ? '0.28rem 0.42rem' : '0.48rem 0.6rem',
          borderRadius: '6px',
          border: period === 'AM' ? '1px solid rgba(251,191,36,0.55)' : '1px solid rgba(99,102,241,0.55)',
          background: period === 'AM' ? 'rgba(251,191,36,0.16)' : 'rgba(99,102,241,0.18)',
          color: period === 'AM' ? '#fbbf24' : '#a5b4fc',
          fontSize: compact ? '0.7rem' : '0.78rem',
          fontWeight: 900,
          cursor: disabled ? 'not-allowed' : 'pointer',
          minWidth: compact ? '38px' : '46px',
        }}
        title="Toca para cambiar entre AM y PM"
      >
        {period}
      </button>
      {allowEmpty && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('')}
          title="Quitar límite"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '0 0.2rem',
            fontSize: '0.85rem',
            fontWeight: 900,
          }}
        >
          ×
        </button>
      )}
    </div>
  );
};
