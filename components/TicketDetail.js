'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import StatusBadge from './StatusBadge';

// Load map without SSR (Leaflet needs window)
const IncidentMap = dynamic(() => import('./IncidentMap'), {
  ssr: false,
  loading: () => (
    <div style={{
      height: '200px',
      borderRadius: 'var(--radius-md)',
      background: 'var(--bg-primary)',
      border: '1px solid var(--border-subtle)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--text-muted)',
      fontSize: '0.8rem',
    }}>Loading map…</div>
  ),
});

const classificationIcons = {
  police: '🚔',
  ambulance: '🚑',
  fire: '🚒',
  multiple: '🚨',
};

const severityColors = {
  critical: 'var(--severity-critical)',
  high: 'var(--severity-high)',
  medium: 'var(--severity-medium)',
  low: 'var(--severity-low)',
};

export default function TicketDetail({ ticket, onClose, onAction }) {
  const [loading, setLoading] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [dispatchServices, setDispatchServices] = useState(
    ticket.ai_recommended_dispatch || ['police']
  );
  const [severity, setSeverity] = useState(ticket.ai_severity || 'medium');


  const handleApprove = async () => {
    setLoading('approve');
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: 'Approved by admin',
          dispatch_services: dispatchServices,
        }),
      });
      const data = await res.json();
      if (data.success) {
        onAction('approved', data.ticket);
      }
    } catch (e) {
      console.error('Approve error:', e);
    }
    setLoading(null);
  };

  const handleReject = async () => {
    if (!showRejectInput) {
      setShowRejectInput(true);
      return;
    }
    setLoading('reject');
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason || 'Rejected by admin' }),
      });
      const data = await res.json();
      if (data.success) {
        onAction('rejected', data.ticket);
      }
    } catch (e) {
      console.error('Reject error:', e);
    }
    setLoading(null);
  };

  const handleDispatch = async () => {
    setLoading('dispatch');
    try {
      const res = await fetch(`/api/dispatch/${ticket.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ services: dispatchServices }),
      });
      const data = await res.json();
      if (data.success) {
        onAction('dispatched', { ...ticket, status: 'dispatched', dispatch_log: data.results });
      }
    } catch (e) {
      console.error('Dispatch error:', e);
    }
    setLoading(null);
  };

  const handleResolve = async () => {
    setLoading('resolve');
    try {
      const res = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'resolved' }),
      });
      const data = await res.json();
      if (data.ticket) {
        onAction('resolved', data.ticket);
      }
    } catch (e) {
      console.error('Resolve error:', e);
    }
    setLoading(null);
  };
  
  const handleSeverityChange = async (newSeverity) => {
    setSeverity(newSeverity);
    try {
      await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_severity: newSeverity }),
      });
      // Silent update on success - the local state is already changed
    } catch (e) {
      console.error('Severity update error:', e);
      // Fallback if failed
      setSeverity(ticket.ai_severity);
    }
  };


  const toggleService = (service) => {
    setDispatchServices(prev => 
      prev.includes(service)
        ? prev.filter(s => s !== service)
        : [...prev, service]
    );
  };

  const hasLocation = ticket.caller_location?.lat && ticket.caller_location?.lng;
  const showMap = hasLocation && ['ai_analyzed', 'approved', 'dispatched', 'resolved'].includes(ticket.status);
  const severityColor = severityColors[severity] || 'var(--text-muted)';


  return (
    <div className="modal-overlay" onClick={(e) => e.target.className === 'modal-overlay' && onClose()}>
      <div className="modal-content">
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '2rem' }}>{classificationIcons[ticket.ai_classification] || '📞'}</span>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '4px' }}>
                {ticket.ai_classification ? ticket.ai_classification.charAt(0).toUpperCase() + ticket.ai_classification.slice(1) : 'Pending'} Emergency
              </h2>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <StatusBadge status={ticket.status} />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  ID: {ticket.id?.slice(0, 8)}...
                </span>
              </div>
            </div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {/* Severity & Classification */}
          <div className="detail-grid">
            <div className="detail-card">
              <span className="detail-label">Severity</span>
              {['ai_analyzed', 'approved'].includes(ticket.status) ? (
                <select
                  value={severity}
                  onChange={(e) => handleSeverityChange(e.target.value)}
                  className="severity-select"
                  style={{
                    color: severityColor,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background: 'transparent',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '4px',
                    padding: '2px 4px',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    outline: 'none',
                    width: '100%',
                    marginTop: '4px'
                  }}
                >
                  <option value="critical">CRITICAL</option>
                  <option value="high">HIGH</option>
                  <option value="medium">MEDIUM</option>
                  <option value="low">LOW</option>
                </select>
              ) : (
                <span className="detail-value" style={{ color: severityColor, fontWeight: 700, textTransform: 'uppercase' }}>
                  {severity}
                </span>
              )}
            </div>

            <div className="detail-card">
              <span className="detail-label">Classification</span>
              <span className="detail-value">{ticket.ai_classification || 'Pending'}</span>
            </div>
            <div className="detail-card">
              <span className="detail-label">Caller</span>
              <span className="detail-value">{ticket.caller_phone || 'Web Caller'}</span>
            </div>
            <div className="detail-card">
              <span className="detail-label">Location</span>
              <span className="detail-value" style={{ fontSize: '0.75rem' }}>
                {ticket.caller_location 
                  ? `${ticket.caller_location.lat?.toFixed(4)}, ${ticket.caller_location.lng?.toFixed(4)}`
                  : 'Unknown'}
              </span>
            </div>
          </div>

          {/* Location Map — visible after approval so admin can see the neighbourhood */}
          {showMap && (
            <div className="detail-section">
              <h4 className="section-title">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
                Incident Location
              </h4>
              <IncidentMap singleTicket={ticket} height="200px" />
            </div>
          )}

          {/* AI Summary */}
          <div className="detail-section">
            <h4 className="section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
                <line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
              AI Analysis
            </h4>
            <p style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>{ticket.ai_summary || 'Analysis pending...'}</p>
            {ticket.ai_notes && (
              <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
                <strong>Notes:</strong> {ticket.ai_notes}
              </p>
            )}
          </div>

          {/* Recommended Dispatch — editable in ai_analyzed and approved states */}
          <div className="detail-section">
            <h4 className="section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
              Recommended Dispatch
              {(ticket.status === 'ai_analyzed' || ticket.status === 'approved') && (
                <span style={{ fontSize: '0.7rem', color: 'var(--accent-cyan)', marginLeft: '8px', fontWeight: 400 }}>
                  Click to toggle
                </span>
              )}
            </h4>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {['police', 'ambulance', 'fire'].map(service => {
                const isSelected = dispatchServices.includes(service);
                const isRecommended = (ticket.ai_recommended_dispatch || []).includes(service);
                const isEditable = ticket.status === 'ai_analyzed' || ticket.status === 'approved';
                return (
                  <button
                    key={service}
                    onClick={() => isEditable && toggleService(service)}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${isSelected ? 'var(--accent-blue)' : 'var(--border-subtle)'}`,
                      background: isSelected ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg-tertiary)',
                      color: isSelected ? 'var(--accent-blue)' : 'var(--text-secondary)',
                      fontSize: '0.85rem',
                      fontWeight: 500,
                      cursor: isEditable ? 'pointer' : 'default',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      transition: 'all var(--transition-fast)',
                      transform: isEditable && isSelected ? 'scale(1.02)' : 'scale(1)',
                    }}
                  >
                    {classificationIcons[service]} {service.charAt(0).toUpperCase() + service.slice(1)}
                    {isRecommended && <span style={{ fontSize: '0.65rem', color: 'var(--accent-cyan)' }}>AI ✓</span>}
                  </button>
                );
              })}
            </div>
            {ticket.status === 'ai_analyzed' && (
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                Your selection will be saved when you approve.
              </p>
            )}
          </div>

          {/* Transcript */}
          <div className="detail-section">
            <h4 className="section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
              Call Transcript
            </h4>
            <div style={{
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              maxHeight: '200px',
              overflowY: 'auto',
              fontSize: '0.825rem',
              lineHeight: 1.7,
              whiteSpace: 'pre-wrap',
              color: 'var(--text-secondary)',
            }}>
              {ticket.transcript || 'No transcript available'}
            </div>
          </div>

          {/* Dispatch Log */}
          {ticket.dispatch_log && ticket.dispatch_log.length > 0 && (
            <div className="detail-section">
              <h4 className="section-title">📋 Dispatch Log</h4>
              {ticket.dispatch_log.map((log, i) => (
                <div key={i} style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: log.success ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                  border: `1px solid ${log.success ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`,
                  fontSize: '0.8rem',
                  marginBottom: '6px',
                }}>
                  {classificationIcons[log.service] || '🔹'} {log.service} → {log.number} • 
                  {log.success ? ' ✅ Success' : ` ❌ ${log.error}`}
                  {log.demo && ' (Demo)'}
                  {log.provider === 'vapi' && ' (Vapi AI)'}
                </div>
              ))}
            </div>
          )}

          {/* Admin Notes */}
          {ticket.admin_notes && (
            <div className="detail-section">
              <h4 className="section-title">📝 Admin Notes</h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{ticket.admin_notes}</p>
            </div>
          )}

          {/* Reject Reason Input */}
          {showRejectInput && (
            <div className="detail-section" style={{ animation: 'fade-in 0.2s ease' }}>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection..."
                style={{
                  width: '100%',
                  padding: 'var(--space-md)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  resize: 'vertical',
                  minHeight: '80px',
                  fontFamily: 'inherit',
                  outline: 'none',
                }}
              />
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="modal-actions">
          {ticket.status === 'ai_analyzed' && (
            <>
              <button className="action-button approve" onClick={handleApprove} disabled={loading === 'approve'}>
                {loading === 'approve' ? '⏳ Approving...' : '✅ Approve'}
              </button>
              <button className="action-button reject" onClick={handleReject} disabled={loading === 'reject'}>
                {loading === 'reject' ? '⏳ Rejecting...' : '❌ Reject'}
              </button>
            </>
          )}
          {ticket.status === 'approved' && (
            <button className="action-button dispatch" onClick={handleDispatch} disabled={loading === 'dispatch'}>
              {loading === 'dispatch' ? '⏳ Dispatching...' : `🚀 Dispatch (${dispatchServices.join(', ')})`}
            </button>
          )}
          {ticket.status === 'dispatched' && (
            <button className="action-button approve" onClick={handleResolve} disabled={loading === 'resolve'}>
              {loading === 'resolve' ? '⏳ Resolving...' : '✅ Resolve Ticket'}
            </button>
          )}

          <button className="action-button secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
