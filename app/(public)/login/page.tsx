'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  marginBottom: '6px',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '11px 14px',
  border: '1.5px solid var(--border)',
  borderRadius: '7px',
  fontSize: '15px',
  fontFamily: 'var(--font-body)',
  color: 'var(--text)',
  boxSizing: 'border-box',
  outline: 'none',
  transition: 'border-color 0.15s',
};

const linkButtonStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: 'var(--gold)',
  fontWeight: 600,
  cursor: 'pointer',
  padding: 0,
  fontSize: '13px',
  textDecoration: 'underline',
  fontFamily: 'var(--font-body)',
};

function submitButtonStyle(disabled: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '12px',
    background: disabled ? 'var(--navy-light)' : 'var(--navy)',
    color: '#fff',
    border: 'none',
    borderRadius: '7px',
    fontSize: '15px',
    fontWeight: 700,
    fontFamily: 'var(--font-body)',
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'background 0.15s',
    letterSpacing: '0.01em',
  };
}

const focusGold = (e: React.FocusEvent<HTMLInputElement>) => { e.currentTarget.style.borderColor = 'var(--gold)'; };
const blurBorder = (e: React.FocusEvent<HTMLInputElement>) => { e.currentTarget.style.borderColor = 'var(--border)'; };

const RESEND_COOLDOWN_SECONDS = 30;

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Passed to the server, which only accepts a relative path on this site, or
  // (with subdomains on) a URL on one of our own hosts
  const redirect = searchParams.get('redirect') ?? '';

  const [step, setStep] = useState<'email' | 'code'>(searchParams.get('code') ? 'code' : 'email');
  const [emailSent, setEmailSent] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function requestLink(): Promise<boolean> {
    const res = await fetch('/api/auth/request-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), redirect }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Something went wrong. Please try again.');
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (await requestLink()) {
        setEmailSent(true);
        setCode('');
        setStep('code');
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!email.trim() || cooldown > 0) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (await requestLink()) {
        setEmailSent(true);
        setNotice('We sent another email. Use the code from the newest one.');
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = code.replace(/\D/g, '');
    if (!email.trim() || cleanCode.length !== 6) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: cleanCode, remember, redirect }),
      });
      const json = await res.json();
      if (json.success) {
        // The server only returns a path, or a URL on one of our own hosts
        const target: string = json.redirect || '/dashboard';
        if (/^https?:\/\//.test(target)) window.location.assign(target);
        else router.replace(target);
        return; // keep the button disabled while we navigate
      }
      setError(json.message || "That code didn't work. Please try again.");
      setLoading(false);
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  }

  function useDifferentEmail() {
    setStep('email');
    setEmailSent(false);
    setEmail('');
    setCode('');
    setError('');
    setNotice('');
  }

  const cleanCodeLength = code.replace(/\D/g, '').length;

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
      <div style={{
        width: '100%',
        maxWidth: '440px',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '8px',
          }}>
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

        {/* Card */}
        <div style={{
          background: '#fff',
          borderRadius: '12px',
          padding: '40px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}>
          {error && (
            <div role="alert" style={{
              padding: '10px 14px',
              borderRadius: '6px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: 'var(--error)',
              fontSize: '13px',
              lineHeight: 1.5,
              marginBottom: '16px',
            }}>
              {error}
            </div>
          )}

          {step === 'code' ? (
            <>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>📬</div>
                <h2 style={{
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 700,
                  fontSize: '22px',
                  color: 'var(--navy)',
                  margin: '0 0 12px',
                }}>{emailSent ? 'Check your email' : 'Enter your login code'}</h2>
                <p style={{
                  color: 'var(--text-muted)',
                  fontSize: '15px',
                  lineHeight: 1.6,
                  margin: '0 0 24px',
                }}>
                  {emailSent ? (
                    <>
                      If <strong style={{ color: 'var(--text)' }}>{email.trim()}</strong> belongs to an approved account,
                      we&apos;ve sent a login link and a six-digit code. Click the link, or enter the code below.
                      Both expire in 15 minutes.
                    </>
                  ) : (
                    <>Enter your email address and the six-digit code from your login email.</>
                  )}
                </p>
              </div>

              {notice && (
                <div role="status" style={{
                  padding: '10px 14px',
                  borderRadius: '6px',
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  fontSize: '13px',
                  marginBottom: '16px',
                }}>
                  {notice}
                </div>
              )}

              <form onSubmit={handleCode}>
                {!emailSent && (
                  <div style={{ marginBottom: '16px' }}>
                    <label htmlFor="login-email" style={labelStyle}>Email address</label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      autoFocus
                      style={inputStyle}
                      onFocus={focusGold}
                      onBlur={blurBorder}
                    />
                  </div>
                )}

                <div style={{ marginBottom: '16px' }}>
                  <label htmlFor="login-code" style={labelStyle}>Six-digit code</label>
                  <input
                    id="login-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9 ]*"
                    maxLength={7}
                    value={code}
                    onChange={e => setCode(e.target.value.replace(/[^\d ]/g, ''))}
                    placeholder="123 456"
                    required
                    autoFocus={emailSent}
                    style={{
                      ...inputStyle,
                      fontSize: '22px',
                      letterSpacing: '0.2em',
                      textAlign: 'center',
                      fontFamily: "'SFMono-Regular', Menlo, Consolas, monospace",
                    }}
                    onFocus={focusGold}
                    onBlur={blurBorder}
                  />
                </div>

                <label style={{
                  display: 'flex',
                  alignItems: 'center',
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
                  type="submit"
                  disabled={loading || cleanCodeLength !== 6 || !email.trim()}
                  style={submitButtonStyle(loading || cleanCodeLength !== 6 || !email.trim())}
                >
                  {loading ? 'Checking…' : 'Log in'}
                </button>
              </form>

              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '20px 0 0', textAlign: 'center', lineHeight: 1.7 }}>
                {emailSent ? (
                  <>
                    Didn&apos;t receive it? Check your spam or junk folder, or{' '}
                    {cooldown > 0 ? (
                      <span>send it again in {cooldown}s</span>
                    ) : (
                      <button type="button" onClick={handleResend} disabled={loading} style={linkButtonStyle}>
                        send it again
                      </button>
                    )}
                    .<br />
                  </>
                ) : null}
                <button type="button" onClick={useDifferentEmail} style={linkButtonStyle}>
                  {emailSent ? 'Use a different email address' : 'Send me a login email instead'}
                </button>
              </p>
            </>
          ) : (
            <>
              <h1 style={{
                fontFamily: 'var(--font-heading)',
                fontWeight: 700,
                fontSize: '24px',
                color: 'var(--navy)',
                margin: '0 0 8px',
              }}>Log in to NPCollab</h1>
              <p style={{
                color: 'var(--text-muted)',
                fontSize: '14px',
                margin: '0 0 28px',
                lineHeight: 1.5,
              }}>
                Enter your email address and we&apos;ll send you a one-time login link and code.
              </p>

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '16px' }}>
                  <label htmlFor="login-email" style={labelStyle}>
                    Email address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    autoFocus
                    style={inputStyle}
                    onFocus={focusGold}
                    onBlur={blurBorder}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !email.trim()}
                  style={submitButtonStyle(loading || !email.trim())}
                >
                  {loading ? 'Sending…' : 'Send Login Link'}
                </button>
              </form>

              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '16px 0 0', textAlign: 'center' }}>
                Already have a code?{' '}
                <button type="button" onClick={() => { setError(''); setStep('code'); }} style={linkButtonStyle}>
                  Enter it here
                </button>
              </p>

              <div style={{
                marginTop: '24px',
                paddingTop: '20px',
                borderTop: '1px solid var(--border)',
                textAlign: 'center',
              }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                  Don&apos;t have an account?{' '}
                  <Link
                    href="/request-access"
                    style={{
                      color: 'var(--gold)',
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    Request access
                  </Link>
                </span>
              </div>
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

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
