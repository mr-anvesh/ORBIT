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
      <header className={styles.header}>
        <div className={styles.logo}>🚨 ORBIT <span>/ Responder</span></div>
      </header>

      <main className={styles.main}>
        <div className={styles.card}>
          <h1 className={styles.title}>Unit Duty Status</h1>
          <p className={styles.subtitle}>
            Manage your status and broadcast your live location to dispatch.
          </p>

          <div className={styles.form}>
            <div className={styles.inputGroup}>
              <label>Unit ID</label>
              <input
                type="text"
                placeholder="e.g. POLICE-101"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                disabled={isOnDuty}
              />
            </div>

            <div className={styles.inputGroup}>
              <label>Service Type</label>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                disabled={isOnDuty}
              >
                <option value="police">Police</option>
                <option value="fire">Fire</option>
                <option value="ambulance">Ambulance</option>
              </select>
            </div>

            <button
              className={`${styles.dutyBtn} ${isOnDuty ? styles.offDuty : styles.onDuty}`}
              onClick={toggleDuty}
            >
              {isOnDuty ? 'End Duty / Stop Tracking' : 'Go On-Duty / Start Tracking'}
            </button>

            {error && <div className={styles.error}>{error}</div>}
          </div>

          {isOnDuty && (
            <div className={styles.statusPanel}>
              <div className={styles.statusLine}>
                <span className={styles.dot} /> 
                Live Tracking Active
              </div>
              {location && (
                <div className={styles.coords}>
                  {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
