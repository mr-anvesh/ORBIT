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
  critical: 'var(--severity-critical)',
  high: 'var(--severity-high)',
  medium: 'var(--severity-medium)',
  low: 'var(--severity-low)',
  resolved: 'var(--ink-4)',
};

function getMarkerColor(ticket) {
  if (ticket.status === 'resolved') return SEVERITY_COLORS.resolved;
  return SEVERITY_COLORS[ticket.ai_severity] || SEVERITY_COLORS.medium;
}

function createSvgIcon(color, isResponder = false) {
  const svg = isResponder ? `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="14" fill="white" stroke="var(--ink)" stroke-width="2"/>
      <circle cx="16" cy="16" r="6" fill="var(--ink)"/>
      <circle cx="16" cy="16" r="10" fill="none" stroke="var(--ink)" stroke-width="1" stroke-dasharray="2,2"/>
    </svg>
  ` : `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="12" fill="white" stroke="${color}" stroke-width="2"/>
      <circle cx="16" cy="16" r="4" fill="${color}"/>
      <line x1="16" y1="0" x2="16" y2="8" stroke="${color}" stroke-width="2"/>
      <line x1="16" y1="24" x2="16" y2="32" stroke="${color}" stroke-width="2"/>
      <line x1="0" y1="16" x2="8" y2="16" stroke="${color}" stroke-width="2"/>
      <line x1="24" y1="16" x2="32" y2="16" stroke="${color}" stroke-width="2"/>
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

  // Dynamically import leaflet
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

  // Initialise map
  useEffect(() => {
    if (!leafletReady || !mapContainerRef.current || mapRef.current) return;
    const L = leafletModules.current;
    const map = L.map(mapContainerRef.current, {
      center: [39.8283, -98.5795],
      zoom: 4,
      zoomControl: false, // Custom clean zoom? Or just disabled for aesthetic
      attributionControl: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [leafletReady]);

  // Update markers
  useEffect(() => {
    if (!mapRef.current || !leafletReady) return;
    const L = leafletModules.current;
    const map = mapRef.current;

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
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -16],
      });

      const classIcons = { police: '🚔', ambulance: '🚑', fire: '🚒', multiple: '🚨' };
      const classIcon = classIcons[t.ai_classification] || '📞';

      const popup = L.popup({ className: 'custom-map-popup' }).setContent(`
        <div style="font-family:'Syne', sans-serif; min-width:200px; padding: 4px;">
          <div style="font-family:'DM Mono', monospace; font-size:0.6rem; color:var(--ink-4); letter-spacing:0.04em; margin-bottom:4px;">
            LOG_REF::${t.id?.slice(0, 8).toUpperCase()}
          </div>
          <div style="font-weight:800; font-size:1rem; color:var(--ink); margin-bottom:8px; display:flex; align-items:center; gap:8px;">
            <span style="filter:grayscale(1)">${classIcon}</span>
            ${t.ai_classification?.toUpperCase() || 'UNKNOWN'}
          </div>
          <div style="font-size:0.75rem; color:var(--ink-2); line-height:1.4; margin-bottom:12px;">
            ${t.ai_summary ? t.ai_summary.slice(0, 80) + '...' : 'TRANSMITTING...'}
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
             <span style="font-family:'DM Mono', monospace; font-size:0.65rem; font-weight:700; color:${color};">${(t.ai_severity || 'analysis').toUpperCase()}</span>
             <span style="font-family:'DM Mono', monospace; font-size:0.6rem; color:var(--ink-4);">${t.status?.toUpperCase().slice(0, 3)}</span>
          </div>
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

      const icon = L.icon({
        iconUrl: createSvgIcon('var(--ink)', true),
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -16],
      });

      const popup = L.popup({ className: 'custom-map-popup' }).setContent(`
        <div style="font-family:'Syne', sans-serif; min-width:160px; padding: 4px;">
          <div style="font-family:'DM Mono', monospace; font-size:0.65rem; font-weight:800; color:var(--ink); margin-bottom:2px;">
            UNIT::${r.unit_id?.toUpperCase()}
          </div>
          <div style="font-size:0.6rem; color:var(--ink-4); font-family:'DM Mono', monospace; letter-spacing:0.04em; text-transform:uppercase;">
            DEPLOYED_${r.service_type}_UNIT
          </div>
        </div>
      `);

      const marker = L.marker([r.location.lat, r.location.lng], { icon })
        .addTo(map)
        .bindPopup(popup);

      markersRef.current.push(marker);
    });

    if (locatedTickets.length === 1) {
      map.setView(
        [locatedTickets[0].caller_location.lat, locatedTickets[0].caller_location.lng],
        singleTicket ? 16 : 14
      );
    } else if (locatedTickets.length > 1) {
      const bounds = L.latLngBounds(
        locatedTickets.map(t => [t.caller_location.lat, t.caller_location.lng])
      );
      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [tickets, responders, singleTicket, leafletReady, onTicketClick]);

  return (
    <div
      style={{
        width: '100%',
        height,
        borderRadius: 'var(--r-lg)',
        overflow: 'hidden',
        border: '1px solid var(--border-default)',
        background: 'var(--surface)',
        position: 'relative',
      }}
    >
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
      <div style={{
          position: 'absolute',
          bottom: '12px',
          right: '12px',
          background: 'var(--white-pure)',
          border: '1px solid var(--border-default)',
          padding: '4px 8px',
          borderRadius: 'var(--r-sm)',
          fontFamily: 'DM Mono',
          fontSize: '0.6rem',
          color: 'var(--ink-4)',
          pointerEvents: 'none',
          zIndex: 1000
      }}>
          ORBIT_GEOSPATIAL_LAYER_V2
      </div>
    </div>
  );
}
