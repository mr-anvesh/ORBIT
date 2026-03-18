'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import StatusBadge from './StatusBadge';

// Load map without SSR (Leaflet needs window)
const IncidentMap = dynamic(() => import('./IncidentMap'), {
  ssr: false,
  loading: () => (
    <div style={{
      height: '240px',
      borderRadius: 'var(--r-md)',
      background: 'var(--surface)',
      border: '1px solid var(--border-default)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--ink-4)',
      fontFamily: 'DM Mono, monospace',
      fontSize: '0.7rem',
    }}>[ INITIALIZING GEOSPATIAL ENGINE... ]</div>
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
  const transcriptEndRef = useRef(null);

  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [ticket.transcript]);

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
    } catch (e) {
      console.error('Severity update error:', e);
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
  const severityColor = severityColors[severity] || 'var(--ink-4)';

  return (
    <div className="modal-overlay" onClick={(e) => e.target.className === 'modal-overlay' && onClose()}>
      <div className="modal-content" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px' }}>
        
        {/* Main Body */}
        <div style={{ padding: '40px', borderRight: '1px solid var(--border-default)', overflowY: 'auto', maxHeight: '90vh' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '32px' }}>
            <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
               <span style={{ fontSize: '3rem', filter: 'grayscale(0.5)' }}>{classificationIcons[ticket.ai_classification] || '📞'}</span>
               <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ fontFamily: 'DM Mono', fontSize: '0.7rem', color: 'var(--ink)', fontWeight: 600 }}>LOG::{ticket.id?.slice(0, 8).toUpperCase()}</span>
                    <span style={{ color: 'var(--border-strong)', fontSize: '0.7rem' }}>/</span>
                    <span style={{ fontFamily: 'DM Mono', fontSize: '0.7rem', color: 'var(--ink-4)' }}>REV_01</span>
                  </div>
                  <h2 style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--ink)', letterSpacing: '-0.02em', lineHeight: 1 }}>
                    {ticket.ai_classification ? ticket.ai_classification.toUpperCase() : 'AWAITING'}
                  </h2>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '12px' }}>
                    <StatusBadge status={ticket.status} />
                    <span style={{ height: '4px', width: '4px', borderRadius: '50%', background: 'var(--border-strong)' }} />
                    <span style={{ fontSize: '0.75rem', color: 'var(--ink-3)', fontWeight: 500 }}>EMERGENCY_DATA_FEED</span>
                  </div>
               </div>
            </div>
            <button className="modal-close" onClick={onClose} style={{ padding: '10px', borderRadius: '50%', background: 'var(--surface)', transition: 'all 0.2s' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '24px', marginBottom: '40px' }}>
             <div className="detail-card" style={{ padding: '20px', background: 'var(--white-pure)', border: '1px solid var(--border-default)', borderRadius: 'var(--r-lg)' }}>
                <span className="data-label" style={{ marginBottom: '8px', display: 'block' }}>PRIORITY_LEVEL</span>
                <select
                  value={severity}
                  onChange={(e) => handleSeverityChange(e.target.value)}
                  style={{ color: severityColor, fontWeight: 800, border: 'none', background: 'none', fontSize: '1.125rem', width: '100%', outline: 'none', appearance: 'none', cursor: 'pointer' }}
                >
                  <option value="critical">CRITICAL_ALPHA</option>
                  <option value="high">HIGH_BETA</option>
                  <option value="medium">MEDIUM_GAMMA</option>
                  <option value="low">LOW_DELTA</option>
                </select>
             </div>
             <div className="detail-card" style={{ padding: '20px', background: 'var(--white-pure)', border: '1px solid var(--border-default)', borderRadius: 'var(--r-lg)' }}>
                <span className="data-label" style={{ marginBottom: '8px', display: 'block' }}>INCIDENT_TYPE</span>
                <span style={{ fontWeight: 800, color: 'var(--ink)', display: 'block', fontSize: '1.125rem' }}>{ticket.ai_classification?.toUpperCase() || 'CALIBRATING...'}</span>
             </div>
          </div>

          <div style={{ marginBottom: '40px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 className="section-header" style={{ margin: 0 }}>Incident Intelligence Report</h4>
              <span style={{ fontFamily: 'DM Mono', fontSize: '0.65rem', color: 'var(--ink-4)' }}>GEN_SEC_0{Math.floor(Math.random() * 9)}</span>
            </div>
            <div style={{ background: 'var(--white-pure)', padding: '32px', borderRadius: 'var(--r-xl)', border: '1px solid var(--border-default)' }}>
              <p style={{ fontSize: '1.125rem', lineHeight: 1.6, color: 'var(--ink)', fontWeight: 450, marginBottom: '24px' }}>{ticket.ai_summary || 'Ingesting emergency signal...'}</p>
              {ticket.ai_notes && (
                <div style={{ borderTop: '1px solid var(--surface-2)', paddingTop: '24px' }}>
                   <span className="data-label" style={{ display: 'block', marginBottom: '8px' }}>TACTICAL_OBSERVATIONS</span>
                   <p style={{ fontSize: '0.95rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>{ticket.ai_notes}</p>
                </div>
              )}
            </div>
          </div>

          <div style={{ marginBottom: '40px' }}>
            <h4 className="section-header">Transcript stream</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', background: 'var(--surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--r-xl)', padding: '32px', maxHeight: '440px', overflowY: 'auto', position: 'relative' }}>
               {ticket.transcript ? ticket.transcript.split('\n').filter(l => l.trim()).map((line, i) => {
                  const isAssistant = line.toLowerCase().startsWith('assistant:') || line.toLowerCase().startsWith('operator:');
                  const isUser = line.toLowerCase().startsWith('user:') || line.toLowerCase().startsWith('caller:');
                  let role = isAssistant ? 'assistant' : isUser ? 'user' : 'meta';
                  let content = line.includes(':') ? line.split(':').slice(1).join(':').trim() : line;

                  return (
                    <div key={i} style={{ alignSelf: role === 'assistant' ? 'flex-start' : 'flex-end', maxWidth: '80%' }}>
                       <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexDirection: role === 'assistant' ? 'row' : 'row-reverse' }}>
                          <span style={{ fontSize: '0.75rem', filter: 'grayscale(1)' }}>{role === 'assistant' ? '🚨' : '👤'}</span>
                          <span className="data-label" style={{ fontSize: '0.6rem' }}>{role === 'assistant' ? 'SYSTEM_OP' : 'REMOTE_CALLER'}</span>
                       </div>
                       <div style={{ 
                         padding: '14px 20px', 
                         background: role === 'assistant' ? 'var(--white-pure)' : 'var(--ink)', 
                         color: role === 'assistant' ? 'var(--ink)' : 'var(--white-pure)',
                         borderRadius: 'var(--r-lg)',
                         border: role === 'assistant' ? '1px solid var(--border-default)' : 'none',
                         borderBottomLeftRadius: role === 'assistant' ? '2px' : 'var(--r-lg)',
                         borderBottomRightRadius: role === 'user' ? '2px' : 'var(--r-lg)',
                         fontSize: '0.95rem',
                         lineHeight: 1.55,
                         boxShadow: role === 'assistant' ? 'var(--sh-sm)' : 'none'
                       }}>
                         {content}
                       </div>
                    </div>
                  );
               }) : <p style={{ textAlign: 'center', padding: '60px', color: 'var(--ink-4)', fontSize: '0.7rem', fontFamily: 'DM Mono', letterSpacing: '0.05em' }}>[ LINKING BROADCAST... ]</p>}
               <div ref={transcriptEndRef} />
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div style={{ background: 'var(--surface)', padding: '40px 32px', display: 'flex', flexDirection: 'column', gap: '32px', overflowY: 'auto', maxHeight: '90vh' }}>
          
          <div>
            <h4 className="section-header">Geospatial data</h4>
            {showMap ? (
              <div style={{ borderRadius: 'var(--r-xl)', overflow: 'hidden', border: '1px solid var(--border-default)', marginBottom: '24px', boxShadow: 'var(--sh-sm)' }}>
                <IncidentMap singleTicket={ticket} height="260px" />
              </div>
            ) : (
              <div style={{ height: '120px', background: 'var(--white-pure)', border: '1px solid var(--border-default)', borderRadius: 'var(--r-xl)', display: 'flex', alignItems: 'center', justifyCenter: 'center', padding: '24px', marginBottom: '24px' }}>
                 <p style={{ fontSize: '0.7rem', color: 'var(--ink-4)', textAlign: 'center', width: '100%', fontFamily: 'DM Mono' }}>ORBIT_FIX_LOST</p>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div><span className="data-label">TELE_FIX</span><p style={{ fontWeight: 700, fontSize: '0.95rem', fontFamily: 'DM Mono' }}>{ticket.caller_phone || 'ANONYMOUS'}</p></div>
              <div><span className="data-label">COORDS</span><p style={{ fontWeight: 700, fontSize: '0.95rem', fontFamily: 'DM Mono' }}>{ticket.caller_location ? `${ticket.caller_location.lat.toFixed(6)}, ${ticket.caller_location.lng.toFixed(6)}` : 'NULL'}</p></div>
            </div>
          </div>

          <div>
            <h4 className="section-header">Tactical Config</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {['police', 'ambulance', 'fire'].map(service => {
                const isSelected = dispatchServices.includes(service);
                const isRecommended = (ticket.ai_recommended_dispatch || []).includes(service);
                const isEditable = ticket.status === 'ai_analyzed' || ticket.status === 'approved';
                return (
                  <button key={service} onClick={() => isEditable && toggleService(service)} style={{
                    padding: '16px', borderRadius: 'var(--r-lg)', border: `1px solid ${isSelected ? 'var(--ink)' : 'var(--border-default)'}`,
                    background: isSelected ? 'var(--white-pure)' : 'transparent', color: 'var(--ink)',
                    display: 'flex', alignItems: 'center', gap: '12px', transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)', cursor: isEditable ? 'pointer' : 'default',
                    opacity: isEditable || isSelected ? 1 : 0.4
                  }}>
                    <span style={{ fontSize: '1.5rem', filter: 'grayscale(1)' }}>{classificationIcons[service]}</span>
                    <div style={{ textAlign: 'left' }}>
                       <p style={{ fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.02em' }}>{service}</p>
                       {isRecommended && <p style={{ fontSize: '0.6rem', color: 'var(--red)', fontWeight: 700, fontFamily: 'DM Mono' }}>AI_REC</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {ticket.status === 'ai_analyzed' && (
              <>
                <button className="btn-primary" onClick={handleApprove} disabled={loading === 'approve'}>
                  {loading === 'approve' ? '...' : 'AUTHORIZE_DISPATCH'}
                </button>
                <button className="btn-danger" onClick={handleReject} disabled={loading === 'reject'}>
                  {loading === 'reject' ? '...' : 'DISCARD_LOG'}
                </button>
              </>
            )}
            {ticket.status === 'approved' && (
              <button className="btn-primary" onClick={handleDispatch} disabled={loading === 'dispatch'}>
                {loading === 'dispatch' ? '...' : 'DEPLOY_TACTICAL_UNITS'}
              </button>
            )}
            {ticket.status === 'dispatched' && (
              <button className="btn-primary" onClick={handleResolve} disabled={loading === 'resolve'} style={{ background: 'var(--severity-low)' }}>
                {loading === 'resolve' ? '...' : 'CLOSE_INCIDENT'}
              </button>
            )}
            <button className="btn-secondary" onClick={onClose}>EXIT_INTERFACE</button>
          </div>
        </div>
      </div>
    </div>
  );
}
