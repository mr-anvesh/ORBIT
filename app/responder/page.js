'use client';

import { useState, useEffect, useRef } from 'react';
import styles from './page.module.css';

export default function ResponderDutyPage() {
  const [unitId, setUnitId] = useState('');
  const [serviceType, setServiceType] = useState('police');
  const [isOnDuty, setIsOnDuty] = useState(false);
  const [location, setLocation] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('off-duty');
  const watchId = useRef(null);

  const toggleDuty = async () => {
    if (isOnDuty) {
      // Go Off-Duty
      if (watchId.current) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      setIsOnDuty(false);
      setStatus('off-duty');
      updateResponder('off-duty', location);
    } else {
      // Go On-Duty
      if (!unitId) {
        setError('Please enter a Unit ID');
        return;
      }
      setError(null);

      if (!navigator.geolocation) {
        setError('Geolocation is not supported by your browser');
        return;
      }

      // Geolocation requires a secure context (HTTPS) when not on localhost
      if (typeof window !== 'undefined' && window.location.protocol === 'http:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
        setError('Geolocation requires HTTPS when accessed over the network. Please use a secure URL.');
        setIsOnDuty(false);
        return;
      }

      setIsOnDuty(true);
      setStatus('on-duty');

      watchId.current = navigator.geolocation.watchPosition(
        (position) => {
          const newLoc = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setLocation(newLoc);
          updateResponder('on-duty', newLoc);
        },
        (err) => {
          console.error('Geolocation error:', err);
          let msg = 'Unknown location error';
          if (err.code === 1) msg = 'Location permission denied. Please allow location access in your browser settings.';
          else if (err.code === 2) msg = 'Location unavailable. Check your GPS/network signal.';
          else if (err.code === 3) msg = 'Location request timed out.';
          
          setError(msg);
          setIsOnDuty(false);
          if (watchId.current) {
            navigator.geolocation.clearWatch(watchId.current);
            watchId.current = null;
          }
        },
        { 
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        }
      );
    }
  };

  const updateResponder = async (currentStatus, currentLoc) => {
    try {
      await fetch('/api/responders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unit_id: unitId,
          service_type: serviceType,
          status: currentStatus,
          location: currentLoc,
        }),
      });
    } catch (e) {
      console.error('Failed to update responder status:', e);
    }
  };

  useEffect(() => {
    return () => {
      if (watchId.current) navigator.geolocation.clearWatch(watchId.current);
    };
  }, []);

  return (
    <div className={styles.page}>
      {/* Background Effects */}
      <div className={styles.bgGrid} />
      <div className={styles.bgGlow} />
      <div className={styles.bgGlow2} />

      <header className={styles.header}>
        <div className={styles.logo}>
          ORBIT <span className={styles.logoDivider}>/</span> <span className={styles.logoSub}>RESPONDER_UNIT</span>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.container}>
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h1 className={styles.title}>Deployment</h1>
              <p className={styles.subtitle}>
                Initialize your live tactical status and geospatial telemetry stream.
              </p>
            </div>

            <div className={styles.form}>
              <div className={styles.inputGroup}>
                <label>Unit Call Sign</label>
                <input
                  type="text"
                  placeholder="e.g. ALPHA-01"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  disabled={isOnDuty}
                  className={styles.input}
                />
              </div>

              <div className={styles.inputGroup}>
                <label>Tactical Division</label>
                <div className={styles.selectWrapper}>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    disabled={isOnDuty}
                    className={styles.select}
                  >
                    <option value="police">Police Dept</option>
                    <option value="fire">Fire & Rescue</option>
                    <option value="ambulance">Medical Services</option>
                  </select>
                </div>
              </div>

              <button
                className={`${styles.dutyBtn} ${isOnDuty ? styles.offDuty : styles.onDuty}`}
                onClick={toggleDuty}
              >
                <span className={styles.btnIcon}>
                  {isOnDuty ? '⬡' : '⌬'}
                </span>
                <div className={styles.btnText}>
                  <span className={styles.btnLabel}>
                    {isOnDuty ? 'Terminate Log' : 'Initiate Log'}
                  </span>
                  <span className={styles.btnSubLabel}>
                    {isOnDuty ? 'Cease telemetry broadcast' : 'Broadcasting active GPS stream'}
                  </span>
                </div>
              </button>

              {error && <div className={styles.error}>{error}</div>}
            </div>

            {isOnDuty && (
              <div className={styles.statusPanel}>
                <div className={styles.statusLine}>
                  <span className={styles.dot} /> 
                  TELEMETRY_STREAM_ACTIVE
                </div>
                {location && (
                  <div className={styles.coords}>
                    {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                  </div>
                )}
              </div>
            )}
          </div>
          
          <div className={styles.footerNote}>
            Telemetry is restricted to active log sessions.
          </div>
        </div>
      </main>
    </div>
  );
}
