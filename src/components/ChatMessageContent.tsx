import React from 'react';
import { FileText, Download, Clock, Lock } from 'lucide-react';
import {
  formatFileSize,
  formatRemainingTime,
  getFileBadgeInfo,
  isAttachmentExpired,
  parseChatMessageSegments,
} from '../lib/orderFilesUtils';

interface ChatMessageContentProps {
  content: string;
  isOnPrimaryBg?: boolean;
}

export const ChatMessageContent: React.FC<ChatMessageContentProps> = ({ content, isOnPrimaryBg = false }) => {
  const segments = parseChatMessageSegments(content);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text' && seg.text) {
          return (
            <div key={idx} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.45 }}>
              {seg.text}
            </div>
          );
        }

        if (seg.kind === 'file' && seg.file) {
          const expired = isAttachmentExpired({ expiresAt: seg.file.expiresAt });
          const badge = getFileBadgeInfo(seg.file.name);
          const remaining = formatRemainingTime(seg.file.expiresAt);

          return (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.55rem',
                padding: '0.55rem 0.65rem',
                borderRadius: '10px',
                background: isOnPrimaryBg ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)',
                border: isOnPrimaryBg ? '1px solid rgba(0,0,0,0.22)' : '1px solid rgba(255,255,255,0.12)',
                color: isOnPrimaryBg ? '#09090b' : 'var(--text)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
                <span
                  style={{
                    fontSize: '0.6rem',
                    fontWeight: 900,
                    padding: '0.2rem 0.4rem',
                    borderRadius: '6px',
                    background: isOnPrimaryBg ? 'rgba(0,0,0,0.75)' : badge.bg,
                    color: badge.color,
                    flexShrink: 0,
                  }}
                >
                  {badge.label}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={seg.file.name}
                  >
                    {seg.file.name}
                  </div>
                  <div
                    style={{
                      fontSize: '0.64rem',
                      opacity: 0.8,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    {seg.file.size > 0 && <span>{formatFileSize(seg.file.size)} •</span>}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.18rem' }}>
                      {expired ? <Lock size={10} /> : <Clock size={10} />}
                      {expired ? 'Eliminado (24h)' : remaining}
                    </span>
                  </div>
                </div>
              </div>

              {!expired ? (
                <a
                  href={seg.file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    padding: '0.32rem 0.55rem',
                    borderRadius: '7px',
                    background: isOnPrimaryBg ? '#09090b' : 'var(--primary)',
                    color: isOnPrimaryBg ? '#fbbf24' : '#09090b',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    flexShrink: 0,
                  }}
                >
                  <Download size={12} /> Abrir
                </a>
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    opacity: 0.7,
                    flexShrink: 0,
                  }}
                >
                  <FileText size={11} /> Expirado
                </span>
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
