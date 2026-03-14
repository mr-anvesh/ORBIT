'use client';

import StatusBadge from './StatusBadge';

const severityColors = {
  critical: 'var(--severity-critical)',
  high: 'var(--severity-high)',
  medium: 'var(--severity-medium)',
  low: 'var(--severity-low)',
};

const classificationIcons = {
  police: '🚔',
  ambulance: '🚑',
  fire: '🚒',
  multiple: '🚨',
};

export default function TicketCard({ ticket, onClick }) {
  const timeAgo = (dateStr) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  const severityColor = severityColors[ticket.ai_severity] || 'var(--text-muted)';
  const icon = classificationIcons[ticket.ai_classification] || '📞';

  return (
    <div
      className="ticket-card"
      onClick={() => onClick(ticket)}
      style={{
        padding: 'var(--space-md)',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        cursor: 'pointer',
        transition: 'all var(--transition-default)',
        borderLeft: `3px solid ${severityColor}`,
        animation: 'fade-in 0.3s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--border-default)';
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--border-subtle)';
        e.currentTarget.style.borderLeftColor = severityColor;
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '1.5rem' }}>{icon}</span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '2px' }}>
              {ticket.ai_classification ? ticket.ai_classification.charAt(0).toUpperCase() + ticket.ai_classification.slice(1) : 'Pending'} Emergency
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {ticket.caller_phone || 'Web Caller'} • {timeAgo(ticket.created_at)}
            </div>
          </div>
        </div>
        <StatusBadge status={ticket.status} />
      </div>

      <p style={{
        fontSize: '0.825rem',
        color: 'var(--text-secondary)',
        lineHeight: 1.5,
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        marginBottom: '10px',
      }}>
        {ticket.ai_summary || 'Analysis pending...'}
      </p>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {ticket.ai_severity && (
          <span style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            padding: '3px 8px',
            borderRadius: 'var(--radius-sm)',
            background: `color-mix(in srgb, ${severityColor} 12%, transparent)`,
            color: severityColor,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}>
            {ticket.ai_severity}
          </span>
        )}
        {ticket.ai_recommended_dispatch && ticket.ai_recommended_dispatch.map((s, i) => (
          <span key={i} style={{
            fontSize: '0.7rem',
            padding: '3px 8px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-tertiary)',
            color: 'var(--text-secondary)',
          }}>
            {classificationIcons[s] || '🔹'} {s}
          </span>
        ))}
      </div>
    </div>
  );
}
