'use client';

export default function StatusBadge({ status }) {
  const statusConfig = {
    new: { label: 'New', color: 'var(--status-new)' },
    ai_analyzed: { label: 'AI Analyzed', color: 'var(--status-ai-analyzed)' },
    approved: { label: 'Approved', color: 'var(--status-approved)' },
    dispatched: { label: 'Dispatched', color: 'var(--status-dispatched)' },
    resolved: { label: 'Resolved', color: 'var(--status-resolved)' },
    rejected: { label: 'Rejected', color: 'var(--status-rejected)' },
  };

  const config = statusConfig[status] || { label: status, color: 'var(--text-muted)' };

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 12px',
        borderRadius: 'var(--radius-full)',
        fontSize: '0.75rem',
        fontWeight: 600,
        letterSpacing: '0.02em',
        background: `color-mix(in srgb, ${config.color} 12%, transparent)`,
        color: config.color,
        border: `1px solid color-mix(in srgb, ${config.color} 25%, transparent)`,
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: config.color,
          animation: status === 'new' || status === 'ai_analyzed' ? 'pulse-dot 2s infinite' : 'none',
        }}
      />
      {config.label}
    </span>
  );
}
