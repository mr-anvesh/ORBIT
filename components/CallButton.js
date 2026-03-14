'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

export default function CallButton() {
  const [callStatus, setCallStatus] = useState('idle'); // idle, connecting, active, ended
  const [isMuted, setIsMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [transcript, setTranscript] = useState([]);
  const [location, setLocation] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const vapiRef = useRef(null);
  const timerRef = useRef(null);

  // Request location on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        (err) => {
          setLocationError('Location access denied. Call will proceed without location.');
          console.warn('Geolocation error:', err);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, []);

  // Timer for call duration
  useEffect(() => {
    if (callStatus === 'active') {
      timerRef.current = setInterval(() => {
        setDuration(d => d + 1);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
      if (callStatus === 'idle') setDuration(0);
    }
    return () => clearInterval(timerRef.current);
  }, [callStatus]);

  const formatDuration = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const startCall = useCallback(async () => {
    try {
      setCallStatus('connecting');
      setTranscript([]);
      setDuration(0);

      // Dynamically import VAPI
      const { default: Vapi } = await import('@vapi-ai/web');
      
      const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
      const assistantId = process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID;

      if (!publicKey || !assistantId) {
        // Demo mode — simulate a call
        console.warn('VAPI keys not configured. Running in demo mode.');
        setCallStatus('active');
        
        // Simulate AI conversation
        setTimeout(() => {
          setTranscript(prev => [...prev, { role: 'assistant', text: '911, what is your emergency?' }]);
        }, 1500);
        setTimeout(() => {
          setTranscript(prev => [...prev, { role: 'user', text: 'Demo: This is a simulated emergency call.' }]);
        }, 4000);
        setTimeout(() => {
          setTranscript(prev => [...prev, { role: 'assistant', text: 'I understand. Help is on the way. Stay on the line.' }]);
        }, 6500);
        
        return;
      }

      const vapi = new Vapi(publicKey);
      vapiRef.current = vapi;

      // Event handlers
      vapi.on('call-start', () => {
        setCallStatus('active');
      });

      vapi.on('speech-start', () => {
        setVolumeLevel(0.5);
      });

      vapi.on('speech-end', () => {
        setVolumeLevel(0);
      });

      vapi.on('volume-level', (level) => {
        setVolumeLevel(level);
      });

      vapi.on('message', (msg) => {
        if (msg.type === 'transcript') {
          setTranscript(prev => [...prev, {
            role: msg.role,
            text: msg.transcript,
          }]);
        }
      });

      vapi.on('call-end', () => {
        setCallStatus('ended');
        vapiRef.current = null;
      });

      vapi.on('error', (error) => {
        console.error('VAPI error:', error);
        setCallStatus('ended');
      });

      // Start the call with location context
      const assistantOverrides = {};
      if (location) {
        assistantOverrides.variableValues = {
          caller_latitude: location.lat.toString(),
          caller_longitude: location.lng.toString(),
        };
      }

      await vapi.start(assistantId, assistantOverrides);

    } catch (error) {
      console.error('Failed to start call:', error);
      setCallStatus('idle');
    }
  }, [location]);

  const endCall = useCallback(async () => {
    try {
      if (vapiRef.current) {
        vapiRef.current.stop();
      }
      setCallStatus('ended');
      
      // Submit the call data to our webhook (in case VAPI server URL isn't configured)
      if (transcript.length > 0) {
        const transcriptText = transcript.map(t => `${t.role}: ${t.text}`).join('\n');
        try {
          await fetch('/api/vapi-webhook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transcript: transcriptText,
              caller_phone: 'Web Caller',
              caller_location: location,
            }),
          });
        } catch (e) {
          console.warn('Failed to submit call data:', e);
        }
      }
    } catch (error) {
      console.error('Failed to end call:', error);
    }
  }, [transcript, location]);

  const toggleMute = useCallback(() => {
    if (vapiRef.current) {
      vapiRef.current.setMuted(!isMuted);
    }
    setIsMuted(!isMuted);
  }, [isMuted]);

  const resetCall = () => {
    setCallStatus('idle');
    setTranscript([]);
    setDuration(0);
    setVolumeLevel(0);
  };

  return (
    <div className="call-container">
      {/* Location Status */}
      <div className="location-status">
        {location ? (
          <span className="location-active">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            Location enabled
          </span>
        ) : (
          <span className="location-disabled">
            {locationError || 'Requesting location...'}
          </span>
        )}
      </div>

      {/* Main Call Button Area */}
      <div className={`call-button-wrapper ${callStatus}`}>
        {callStatus === 'idle' && (
          <>
            <div className="pulse-ring ring-1" />
            <div className="pulse-ring ring-2" />
            <div className="pulse-ring ring-3" />
            <button className="call-button" onClick={startCall} id="call-911-btn">
              <div className="call-button-inner">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
                <span className="call-text">CALL 911</span>
              </div>
            </button>
          </>
        )}

        {callStatus === 'connecting' && (
          <div className="connecting-state">
            <div className="connecting-spinner" />
            <p className="connecting-text">Connecting to AI Operator...</p>
          </div>
        )}

        {callStatus === 'active' && (
          <div className="active-call">
            <div className="call-wave-container">
              {[...Array(5)].map((_, i) => (
                <div 
                  key={i} 
                  className="call-wave-bar" 
                  style={{ 
                    height: `${20 + Math.random() * 30 + volumeLevel * 40}px`,
                    animationDelay: `${i * 0.1}s` 
                  }} 
                />
              ))}
            </div>
            <div className="call-timer">{formatDuration(duration)}</div>
            <p className="call-label">Call in Progress</p>
            <div className="call-actions">
              <button className={`action-btn mute-btn ${isMuted ? 'muted' : ''}`} onClick={toggleMute} id="mute-btn">
                {isMuted ? (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="1" y1="1" x2="23" y2="23"/>
                    <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/>
                    <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2c0 .27-.02.54-.05.8"/>
                    <line x1="12" y1="19" x2="12" y2="23"/>
                    <line x1="8" y1="23" x2="16" y2="23"/>
                  </svg>
                ) : (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                    <line x1="12" y1="19" x2="12" y2="23"/>
                    <line x1="8" y1="23" x2="16" y2="23"/>
                  </svg>
                )}
              </button>
              <button className="action-btn end-btn" onClick={endCall} id="end-call-btn">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-5.33-5.33A19.79 19.79 0 0 1 2.79 4.18 2 2 0 0 1 4.79 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11z"/>
                  <line x1="1" y1="1" x2="23" y2="23"/>
                </svg>
              </button>
            </div>
          </div>
        )}

        {callStatus === 'ended' && (
          <div className="ended-state">
            <div className="ended-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--severity-low)" strokeWidth="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
            </div>
            <h3 className="ended-title">Call Ended</h3>
            <p className="ended-description">Your emergency report has been submitted. AI is analyzing your call and a dispatcher will review it shortly.</p>
            <button className="reset-btn" onClick={resetCall} id="new-call-btn">
              New Call
            </button>
          </div>
        )}
      </div>

      {/* Live Transcript */}
      {transcript.length > 0 && (
        <div className="transcript-panel">
          <h4 className="transcript-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            Live Transcript
          </h4>
          <div className="transcript-messages">
            {transcript.map((msg, i) => (
              <div key={i} className={`transcript-msg ${msg.role}`}>
                <span className="msg-role">{msg.role === 'assistant' ? '🤖 AI Operator' : '👤 You'}</span>
                <p className="msg-text">{msg.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
