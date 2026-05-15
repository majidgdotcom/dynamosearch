import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signIn, confirmSignUp, signUp } from 'aws-amplify/auth';

const INDIGO = '#6366f1';
const BORDER = '#e5e7eb';
const WHITE  = '#fff';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [tab,       setTab]       = useState<'signin' | 'signup'>('signin');
  const [email,     setEmail]     = useState('');
  const [password,  setPassword]  = useState('');
  const [code,      setCode]      = useState('');
  const [needCode,  setNeedCode]  = useState(false);
  const [error,     setError]     = useState('');
  const [loading,   setLoading]   = useState(false);

  const handleSignIn = async () => {
    setLoading(true); setError('');
    try {
      await signIn({ username: email, password });
      navigate('/people');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Sign in failed');
    } finally { setLoading(false); }
  };

  const handleSignUp = async () => {
    setLoading(true); setError('');
    try {
      await signUp({ username: email, password, options: { userAttributes: { email } } });
      setNeedCode(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Sign up failed');
    } finally { setLoading(false); }
  };

  const handleConfirm = async () => {
    setLoading(true); setError('');
    try {
      await confirmSignUp({ username: email, confirmationCode: code });
      setTab('signin'); setNeedCode(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Confirmation failed');
    } finally { setLoading(false); }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '10px 14px', borderRadius: 8,
    border: `1px solid ${BORDER}`, fontSize: 14, outline: 'none',
    background: WHITE, boxSizing: 'border-box',
  };

  const btnStyle: React.CSSProperties = {
    width: '100%', padding: '11px', borderRadius: 8, border: 'none',
    background: INDIGO, color: WHITE, fontSize: 14, fontWeight: 700,
    cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1,
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f9fafb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: WHITE, borderRadius: 16, padding: '36px 40px', width: 380, boxShadow: '0 8px 40px rgba(0,0,0,0.1)' }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <span style={{ fontSize: 28 }}>👥</span>
          <h1 style={{ margin: '8px 0 4px', fontSize: 22, fontWeight: 800, color: INDIGO, fontFamily: 'monospace' }}>DynamoSearch</h1>
        </div>

        {!needCode ? (
          <>
            <div style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
              {(['signin', 'signup'] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} style={{ flex: 1, padding: '8px', borderRadius: 7, border: 'none', background: tab === t ? INDIGO : '#f3f4f6', color: tab === t ? WHITE : '#374151', fontSize: 13, fontWeight: tab === t ? 700 : 400, cursor: 'pointer' }}>
                  {t === 'signin' ? 'Sign in' : 'Sign up'}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input type="email"    value={email}    onChange={e => setEmail(e.target.value)}    placeholder="Email"    style={inputStyle} />
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" style={inputStyle} />
              {error && <div style={{ fontSize: 12, color: '#ef4444' }}>{error}</div>}
              <button onClick={tab === 'signin' ? handleSignIn : handleSignUp} disabled={loading} style={btnStyle}>
                {loading ? 'Loading…' : tab === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>Enter the confirmation code sent to {email}.</p>
            <input value={code} onChange={e => setCode(e.target.value)} placeholder="Confirmation code" style={inputStyle} />
            {error && <div style={{ fontSize: 12, color: '#ef4444' }}>{error}</div>}
            <button onClick={handleConfirm} disabled={loading} style={btnStyle}>
              {loading ? 'Confirming…' : 'Confirm'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
