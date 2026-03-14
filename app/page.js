import CallButton from '@/components/CallButton';
import Link from 'next/link';
import styles from './page.module.css';

export default function HomePage() {
  return (
    <div className={styles.page}>
      {/* Background Effects */}
      <div className={styles.bgGrid} />
      <div className={styles.bgGlow} />
      <div className={styles.bgGlow2} />

      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.logo}>
            <span className={styles.logoIcon}>🚨</span>
            <span className={styles.logoText}>AI 911</span>
          </div>
        </div>
        <nav className={styles.headerNav}>
          <Link href="/admin" className={styles.adminLink} id="admin-link">
            Admin Dashboard
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M7 17l9.2-9.2M17 17V7H7"/>
            </svg>
          </Link>
        </nav>
      </header>

      {/* Main Content */}
      <main className={styles.main}>
        <div className={styles.heroSection}>
          <div className={styles.badge}>
            <span className={styles.badgeDot} />
            AI-Powered Emergency Response
          </div>
          
          <h1 className={styles.title}>
            Emergency <span className={styles.titleAccent}>911</span> Dispatch
          </h1>
          
          <p className={styles.subtitle}>
            Connect instantly with our AI emergency operator. Your call is analyzed in real-time 
            and dispatched to the appropriate emergency services.
          </p>
        </div>

        <CallButton />

        {/* Info Cards */}
        <div className={styles.infoGrid}>
          <div className={styles.infoCard}>
            <div className={styles.infoIcon}>🎙️</div>
            <h3>Voice AI Operator</h3>
            <p>Speak naturally — our AI understands your emergency and asks the right questions.</p>
          </div>
          <div className={styles.infoCard}>
            <div className={styles.infoIcon}>🧠</div>
            <h3>Gemini AI Analysis</h3>
            <p>Advanced AI classifies the emergency severity and recommends appropriate services.</p>
          </div>
          <div className={styles.infoCard}>
            <div className={styles.infoIcon}>🚑</div>
            <h3>Instant Dispatch</h3>
            <p>Police, ambulance, or fire services are dispatched after admin approval.</p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={styles.footer}>
        <p>AI 911 Dispatch System • Powered by VAPI, Gemini AI & Twilio</p>
      </footer>
    </div>
  );
}
