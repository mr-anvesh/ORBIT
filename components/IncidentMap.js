'use client';

import { useEffect, useRef, useState } from 'react';

/*
 * Incident Map — uses Leaflet + OpenStreetMap (free, no API key).
 *
 * Marker colour by severity:
 *   critical → red
 *   high     → orange/yellow
 *   medium   → blue
 *   low      → blue
 *   resolved → green
 */

const SEVERITY_COLORS = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#3b82f6',
  low: '#3b82f6',
  resolved: '#22c55e',
};

function getMarkerColor(ticket) {
  if (ticket.status === 'resolved') return SEVERITY_COLORS.resolved;
  return SEVERITY_COLORS[ticket.ai_severity] || SEVERITY_COLORS.medium;
}

function createSvgIcon(color) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40">
      <defs>
        <filter id="shadow" x="-20%" y="-10%" width="140%" height="130%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.35"/>
        </filter>
      </defs>
      <path d="M14 0C6.268 0 0 6.268 0 14c0 10.5 14 26 14 26s14-15.5 14-26C28 6.268 21.732 0 14 0z" 
            fill="${color}" filter="url(#shadow)"/>
      <circle cx="14" cy="14" r="6" fill="white" opacity="0.9"/>
    </svg>
  `;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

export default function IncidentMap({ 
  tickets = [], 
  responders = [], 
  onTicketClick, 
  height = '340px', 
  singleTicket = null 
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const [leafletReady, setLeafletReady] = useState(false);
  const leafletModules = useRef(null);

  // Dynamically import leaflet (it uses window, so can't import at top level)
  useEffect(() => {
    let cancelled = false;

    async function loadLeaflet() {
      try {
        const L = (await import('leaflet')).default;
        await import('leaflet/dist/leaflet.css');
        if (!cancelled) {
          leafletModules.current = L;
          setLeafletReady(true);
        }
      } catch (err) {
        console.error('Failed to load Leaflet:', err);
      }
    }

    loadLeaflet();
    return () => { cancelled = true; };
  }, []);

  // Initialise map once
  useEffect(() => {
    if (!leafletReady || !mapContainerRef.current || mapRef.current) return;

    const L = leafletModules.current;

    const map = L.map(mapContainerRef.current, {
      center: [39.8283, -98.5795], // center of US
      zoom: 4,
      zoomControl: true,
      attributionControl: true,
    });

    // Dark tile layer to match the app theme
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://osm.org/copyright">OSM</a>',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    // Ensure tiles render correctly after container is first painted
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [leafletReady]);

  // Update markers whenever tickets or responders change
  useEffect(() => {
    if (!mapRef.current || !leafletReady) return;

    const L = leafletModules.current;
    const map = mapRef.current;

    // Clear old markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    // 1. Render Incident Markers
    const ticketsToShow = singleTicket ? [singleTicket] : tickets;
    const locatedTickets = ticketsToShow.filter(
      t => t.caller_location && t.caller_location.lat && t.caller_location.lng
    );

    locatedTickets.forEach(t => {
      const color = getMarkerColor(t);
      const icon = L.icon({
        iconUrl: createSvgIcon(color),
        iconSize: [28, 40],
        iconAnchor: [14, 40],
        popupAnchor: [0, -42],
      });

      const classIcons = { police: '🚔', ambulance: '🚑', fire: '🚒', multiple: '🚨' };
      const classIcon = classIcons[t.ai_classification] || '📞';
      const sevLabel = (t.ai_severity || 'unknown').toUpperCase();

      const popup = L.popup({ className: 'dark-popup' }).setContent(`
        <div style="font-family:inherit;min-width:180px;">
          <div style="font-weight:700;font-size:0.9rem;margin-bottom:4px;">
            ${classIcon} ${t.ai_classification ? t.ai_classification.charAt(0).toUpperCase() + t.ai_classification.slice(1) : 'Unknown'} Emergency
          </div>
          <div style="font-size:0.75rem;opacity:0.8;margin-bottom:4px;">
            Severity: <span style="color:${color};font-weight:700;">${sevLabel}</span>
          </div>
          <div style="font-size:0.75rem;opacity:0.7;">${t.ai_summary ? t.ai_summary.slice(0, 100) + (t.ai_summary.length > 100 ? '...' : '') : 'No summary'}</div>
        </div>
      `);

      const marker = L.marker([t.caller_location.lat, t.caller_location.lng], { icon })
        .addTo(map)
        .bindPopup(popup);

      if (onTicketClick) {
        marker.on('click', () => onTicketClick(t));
      }

      markersRef.current.push(marker);
    });

    // 2. Render Responder Markers
    responders.forEach(r => {
      if (!r.location?.lat || !r.location?.lng) return;

      const responderIcons = { police: '🚓', fire: '🚒', ambulance: '🚑' };
      const iconLabel = responderIcons[r.service_type] || '🚨';
      
      const responderIcon = L.divIcon({
        className: 'responder-marker',
        html: `<div style="
          background: #fff;
          border: 2px solid #3b82f6;
          border-radius: 50%;
          width: 32px;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          box-shadow: 0 0 10px rgba(0,0,0,0.5);
        ">${iconLabel}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const popup = L.popup().setContent(`
        <div style="font-family:inherit;">
          <div style="font-weight:700;">${r.unit_id}</div>
          <div style="font-size:0.75rem;color:#3b82f6;">${r.service_type.toUpperCase()} UNIT</div>
          <div style="font-size:0.75rem;opacity:0.7;">Status: ${r.status}</div>
        </div>
      `);

      const marker = L.marker([r.location.lat, r.location.lng], { icon: responderIcon })
        .addTo(map)
        .bindPopup(popup);

      markersRef.current.push(marker);
    });

    // Fit bounds
    if (locatedTickets.length === 1) {
      map.setView(
        [locatedTickets[0].caller_location.lat, locatedTickets[0].caller_location.lng],
        singleTicket ? 15 : 13
      );
    } else if (locatedTickets.length > 1) {
      const bounds = L.latLngBounds(
        locatedTickets.map(t => [t.caller_location.lat, t.caller_location.lng])
      );
      map.fitBounds(bounds, { padding: [30, 30] });
    }
  }, [tickets, responders, singleTicket, leafletReady, onTicketClick]);

  return (
    <div
      style={{
        width: '100%',
        height,
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-primary)',
        position: 'relative',
      }}
    >
      {!leafletReady && (
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.85rem',
          zIndex: 5,
        }}>
          Loading map…
        </div>
      )}
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
