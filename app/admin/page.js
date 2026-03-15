'use client';

import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { getSupabaseBrowser } from '@/lib/supabase-browser';
import TicketCard from '@/components/TicketCard';
import TicketDetail from '@/components/TicketDetail';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import styles from './page.module.css';

// Leaflet needs window — load it dynamically with SSR disabled
const IncidentMap = dynamic(() => import('@/components/IncidentMap'), {
  ssr: false,
  loading: () => (
    <div style={{
      height: '340px',
      borderRadius: 'var(--radius-lg)',
      background: 'var(--bg-card)',
      border: '1px solid var(--border-subtle)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--text-muted)',
      fontSize: '0.85rem',
    }}>Loading map…</div>
  ),
});

export default function AdminDashboard() {
  const [tickets, setTickets] = useState([]);
  const [responders, setResponders] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const audioRef = useRef(null);

  // Fetch tickets
  const fetchTickets = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const res = await fetch(`/api/tickets?${params}`);
      const data = await res.json();
      setTickets(data.tickets || []);
      setLastUpdate(new Date());
    } catch (e) {
      console.error('Failed to fetch tickets:', e);
    }
  }, [statusFilter]);

  // Fetch responders
  const fetchResponders = useCallback(async () => {
    try {
      const res = await fetch('/api/responders');
      const data = await res.json();
      setResponders((data.responders || []).filter(r => r.status !== 'off-duty'));
    } catch (e) {
      console.error('Failed to fetch responders:', e);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchTickets(), fetchResponders()]);
      setLoading(false);
    };
    init();
  }, [fetchTickets, fetchResponders]);

  // Set up Supabase Realtime subscription
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      // No Supabase — poll instead
      const interval = setInterval(() => {
        fetchTickets();
        fetchResponders();
      }, 5000);
      return () => clearInterval(interval);
    }

    // Tickets channel
    const ticketsChannel = supabase
      .channel('tickets-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setTickets(prev => [payload.new, ...prev]);
            playNotification();
          } else if (payload.eventType === 'UPDATE') {
            setTickets(prev => prev.map(t => t.id === payload.new.id ? payload.new : t));
            setSelectedTicket(prev => prev?.id === payload.new.id ? payload.new : prev);
          } else if (payload.eventType === 'DELETE') {
            setTickets(prev => prev.filter(t => t.id !== payload.old.id));
          }
          setLastUpdate(new Date());
        }
      )
      .subscribe();

    // Responders channel
    const respondersChannel = supabase
      .channel('responders-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'responders' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            setResponders(prev => {
              const otherResponders = prev.filter(r => r.unit_id !== payload.new.unit_id);
              if (payload.new.status === 'off-duty') return otherResponders;
              return [...otherResponders, payload.new];
            });
          } else if (payload.eventType === 'DELETE') {
            setResponders(prev => prev.filter(r => r.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ticketsChannel);
      supabase.removeChannel(respondersChannel);
    };
  }, [fetchTickets, fetchResponders]);

  const playNotification = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      osc.type = 'sine';
      gain.gain.value = 0.3;
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) { /* ignore */ }
  };

  const handleTicketAction = (action, updatedTicket) => {
    setTickets(prev => prev.map(t => t.id === updatedTicket.id ? updatedTicket : t));
    setSelectedTicket(updatedTicket);
  };

  // Stats
  const stats = {
    total: tickets.length,
    pending: tickets.filter(t => t.status === 'ai_analyzed').length,
    critical: tickets.filter(t => t.ai_severity === 'critical').length,
    dispatched: tickets.filter(t => t.status === 'dispatched').length,
    resolved: tickets.filter(t => t.status === 'resolved').length,
    onDuty: responders.length,
  };

  const statusOptions = [
    { value: 'all', label: 'All Tickets' },
    { value: 'new', label: 'New' },
    { value: 'ai_analyzed', label: 'Awaiting Review' },
    { value: 'approved', label: 'Approved' },
    { value: 'dispatched', label: 'Dispatched' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'rejected', label: 'Rejected' },
  ];

  // Check if we should show the map section
  const hasLocated = tickets.some(t => t.caller_location?.lat && t.caller_location?.lng);
  const showMap = hasLocated || responders.length > 0;

  return (
    <div className={styles.page}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <Link href="/" className={styles.backLink}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </Link>
          <div className={styles.logo}>
            <span>🚨</span>
            <span className={styles.logoText}>ORBIT</span>
            <span className={styles.logoDivider}>/</span>
            <span className={styles.logoSub}>Admin Dashboard</span>
          </div>
        </div>
        <div className={styles.headerRight}>
          <div className={styles.liveIndicator}>
            <span className={styles.liveDot} />
            LIVE
          </div>
          {lastUpdate && (
            <span className={styles.lastUpdate}>
              Updated {lastUpdate.toLocaleTimeString()}
            </span>
          )}
          <button className={styles.refreshBtn} onClick={() => { fetchTickets(); fetchResponders(); }} id="refresh-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
        </div>
      </header>

      <div className={styles.content}>
        {/* Stats Bar */}
        <div className={styles.statsBar}>
          <div className={styles.statCard}>
            <span className={styles.statValue}>{stats.total}</span>
            <span className={styles.statLabel}>Total Tickets</span>
          </div>
          <div className={`${styles.statCard} ${styles.statPending}`}>
            <span className={styles.statValue}>{stats.pending}</span>
            <span className={styles.statLabel}>Awaiting Review</span>
          </div>
          <div className={`${styles.statCard} ${styles.statCritical}`}>
            <span className={styles.statValue}>{stats.critical}</span>
            <span className={styles.statLabel}>Critical</span>
          </div>
          <div className={`${styles.statCard} ${styles.statDispatched}`}>
            <span className={styles.statValue}>{stats.onDuty}</span>
            <span className={styles.statLabel}>Units On-Duty</span>
          </div>
          <div className={`${styles.statCard} ${styles.statResolved}`}>
            <span className={styles.statValue}>{stats.resolved}</span>
            <span className={styles.statLabel}>Resolved</span>
          </div>
        </div>

        {/* Live Incident Map */}
        {showMap && (
          <div className={styles.mapSection}>
            <h3 className={styles.mapTitle}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              Live Incident Map
              <span className={styles.mapLegend}>
                <span style={{ color: '#ef4444' }}>● Incident</span>
                <span style={{ color: '#3b82f6' }}>● Responder Unit</span>
                <span style={{ color: '#22c55e' }}>● Resolved</span>
              </span>
            </h3>
            <IncidentMap tickets={tickets} responders={responders} onTicketClick={setSelectedTicket} height="340px" />
          </div>
        )}

        {/* Filter Bar */}
        <div className={styles.filterBar}>
          <div className={styles.filters}>
            {statusOptions.map(opt => (
              <button
                key={opt.value}
                className={`${styles.filterBtn} ${statusFilter === opt.value ? styles.filterActive : ''}`}
                onClick={() => setStatusFilter(opt.value)}
              >
                {opt.label}
                {opt.value !== 'all' && (
                  <span className={styles.filterCount}>
                    {tickets.filter(t => opt.value === 'all' || t.status === opt.value).length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Ticket List */}
        <div className={styles.ticketList}>
          {loading ? (
            <div className={styles.emptyState}>
              <div className={styles.spinner} />
              <p>Loading tickets...</p>
            </div>
          ) : tickets.length === 0 ? (
            <div className={styles.emptyState}>
              <span style={{ fontSize: '3rem', marginBottom: '16px' }}>📭</span>
              <h3>No tickets found</h3>
              <p>Emergency tickets will appear here in real-time when calls come in.</p>
              <button className={styles.demoBtn} onClick={async () => {
                try {
                  await fetch('/api/vapi-webhook', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      transcript: "Operator: 911, what's your emergency?\nCaller: There's been a car accident at the intersection of Main Street and 5th Avenue. Two cars collided. One person seems to be injured and unconscious. There's also some smoke coming from one of the vehicles.\nOperator: Is anyone else hurt?\nCaller: The other driver seems okay but shaken up. Please send help quickly!\nOperator: Help is on the way. Stay on the line.",
                      caller_phone: '+1 (555) 123-4567',
                      caller_location: { lat: 40.7128, lng: -74.0060 },
                    }),
                  });
                  fetchTickets();
                } catch (e) {
                  console.error('Demo ticket error:', e);
                }
              }} id="create-demo-ticket-btn">
                Create Demo Ticket
              </button>
            </div>
          ) : (
            <div className={styles.ticketGrid}>
              {tickets.map(ticket => (
                <TicketCard
                  key={ticket.id}
                  ticket={ticket}
                  onClick={setSelectedTicket}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ticket Detail Modal */}
      {selectedTicket && (
        <TicketDetail
          ticket={selectedTicket}
          onClose={() => setSelectedTicket(null)}
          onAction={handleTicketAction}
        />
      )}
    </div>
  );
}
