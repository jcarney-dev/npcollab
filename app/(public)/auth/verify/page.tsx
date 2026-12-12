'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';

type Status = 'ready' | 'submitting' | 'success' | 'expired' | 'used' | 'invalid' | 'error' | 'resending' | 'resent';

const headingStyle: React.CSSProperties = {
  fontFamily: 'var(--font-heading)',
  fontWeight: 700,
  fontSize: '20px',
  color: 'var(--navy)',
  margin: '0 0 12px',
};

const textStyle: React.CSSProperties = {
  color: 'var(--text-muted)',
  fontSize: '14px',
  lineHeight: 1.6,
  margin: '0 0 24px',
};

const primaryButtonStyle: React.CSSProperties = {
  display: 'inline-block',
  width: '100%',
  padding: '12px 28px',
  background: 'var(--navy)',
  color: '#fff',
  border: 'none',
  borderRadius: '7px',
  fontWeight: 700,
  fontSize: '15px',
  fontFamily: 'var(--font-body)',
  textDecoration: 'none',
  cursor: 'pointer',
  boxSizing: 'border-box',
};

const FAILURES: Record<'expired' | 'used' | 'invalid' | 'error', { icon: string; title: string; body: string }> = {
  expired: {
    icon: '⏱️',
    title: 'This link has expired',
    body: 'Login links only last 15 minutes. We can send you a new one.',
  },
  used: {
    icon: '🔁',
    title: 'This link has already been used',
    body: 'Each login link works once. If you opened it on another device or browser, you may already be logged in there. Otherwise we can send you a new one.',
  },
  invalid: {
    icon: '⚠️',
    title: "This link isn't valid",
    body: "The link may be incomplete. Some email apps break long links across lines. Request a new link and use the button in the email, or enter the six-digit code instead.",
  },
  error: {
    icon: '⚠️',
    title: 'Something went wrong',
    body: "We couldn't log you in just now. Please try again, or request a new link.",
  },
};

function VerifyInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const redirect = searchParams.get('redirect') ?? '';

  const [status, setStatus] = useState<Status>(token ? 'ready' : 'invalid');
  const [remember, setRemember] = useState(true);

  const loginHref = redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login';

  // Only runs when the person clicks the button: opening the page never uses the link.
  async function handleContinue() {
    if (!token || status === 'submitting') return;
    setStatus('submitting');
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, remember, redirect }),
      });
      const json = await res.json();
      if (json.success) {
        setStatus('success');
        // The server only returns a path, or a URL on one of our own hosts
        const target: string = json.redirect || '/dashboard';
        if (/^https?:\/\//.test(target)) window.location.assign(target);
        else router.replace(target);
      } else if (json.error === 'expired' || json.error === 'used' || json.error === 'invalid') {
        setStatus(json.error);
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    }
  }

  // "Send me a new link" for an expired or used link: the server finds the address from the old link.
  async function handleResend() {
    if (!token) return;
    setStatus('resending');
    try {
      await fetch('/api/auth/request-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, redirect }),
      });
    } catch {
      // The response is the same either way; show the same message
    }
    setStatus('resent');
  }

  const failure = status === 'expired' || status === 'used' || status === 'invalid' || status === 'error'
    ? FAILURES[status]
    : null;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--navy)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      fontFamily: 'var(--font-body)',
    }}>
      <div style={{ width: '100%', maxWidth: '440px' }}>

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <span style={{ fontSize: '28px' }}>⚕</span>
            <span style={{
              fontFamily: 'var(--font-heading)',
              fontWeight: 700,
              fontSize: '24px',
              color: '#fff',
              letterSpacing: '-0.02em',
            }}>NPCollab</span>
          </div>
          <div style={{ color: 'var(--gold)', fontSize: '13px', fontWeight: 500 }}>
            Australian Nurse Practitioners
          </div>
        </div>

        <div style={{
          background: '#fff',
          borderRadius: '12px',
          padding: '40px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          textAlign: 'center',
        }}>
          {(status === 'ready' || status === 'submitting') && (
            <>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>👋</div>
              <h2 style={headingStyle}>Finish logging in</h2>
              <p style={textStyle}>
                Click the button below to log in to NPCollab on this device.
              </p>

              <label style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                fontSize: '14px',
                color: 'var(--text)',
                marginBottom: '20px',
                cursor: 'pointer',
              }}>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={e => setRemember(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--navy)' }}
                />
                Remember this device for 30 days
              </label>

              <button
                type="button"
                onClick={handleContinue}
                disabled={status === 'submitting'}
                style={{
                  ...primaryButtonStyle,
                  background: status === 'submitting' ? 'var(--navy-light)' : 'var(--navy)',
                  cursor: status === 'submitting' ? 'not-allowed' : 'pointer',
                }}
              >
                {status === 'submitting' ? 'Logging in…' : 'Continue to NPCollab'}
              </button>

              <p style={{ margin: '16px 0 0', fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Untick on a shared or public computer.
              </p>
            </>
          )}

          {status === 'success' && (
            <>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>✅</div>
              <h2 style={headingStyle}>Logged in!</h2>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '14px' }}>
                Taking you to NPCollab…
              </p>
            </>
          )}

          {failure && (
            <>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>{failure.icon}</div>
              <h2 style={headingStyle}>{failure.title}</h2>
              <p style={textStyle}>{failure.body}</p>

              {(status === 'expired' || status === 'used') ? (
                <button type="button" onClick={handleResend} style={primaryButtonStyle}>
                  Send me a new link
                </button>
              ) : (
                <Link href={loginHref} style={primaryButtonStyle}>
                  Send me a new link
                </Link>
              )}

              {status === 'error' && (
                <button
                  type="button"
                  onClick={() => setStatus('ready')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--gold)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0,
                    marginTop: '16px',
                    fontSize: '13px',
                    textDecoration: 'underline',
                  }}
                >
                  Try this link again
                </button>
              )}
            </>
          )}

          {status === 'resending' && (
            <>
              <h2 style={headingStyle}>Sending a new link…</h2>
            </>
          )}

          {status === 'resent' && (
            <>
              <div style={{ fontSize: '48px', marginBottom: '16px' }}>📬</div>
              <h2 style={headingStyle}>Check your email</h2>
              <p style={textStyle}>
                If your account is active, a new login link and six-digit code are on their way. They expire in 15 minutes.
              </p>
              <Link
                href={`/login?code=1${redirect ? `&redirect=${encodeURIComponent(redirect)}` : ''}`}
                style={{ color: 'var(--gold)', fontWeight: 600, fontSize: '13px' }}
              >
                Enter the code instead
              </Link>
            </>
          )}
        </div>

        <p style={{
          textAlign: 'center',
          color: 'rgba(255,255,255,0.35)',
          fontSize: '12px',
          marginTop: '24px',
        }}>
          © {new Date().getFullYear()} NPCollab · Educational purposes only
        </p>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <VerifyInner />
    </Suspense>
  );
}
