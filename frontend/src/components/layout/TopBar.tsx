import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

const INDIGO = '#6366f1';
const BORDER = '#e5e7eb';

export const TopBar: React.FC = () => {
  const { isAuthenticated, isAdmin, email, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const linkStyle = ({ isActive }: { isActive: boolean }): React.CSSProperties => ({
    fontSize: 13, fontWeight: isActive ? 700 : 400,
    color: isActive ? INDIGO : '#374151', textDecoration: 'none',
    padding: '4px 10px', borderRadius: 6,
    background: isActive ? '#eef2ff' : 'transparent',
  });

  return (
    <header style={{
      height: 52, borderBottom: `1px solid ${BORDER}`,
      background: '#fff', display: 'flex', alignItems: 'center',
      padding: '0 24px', gap: 16, flexShrink: 0,
    }}>
      <span style={{ fontWeight: 800, fontSize: 16, color: INDIGO, marginRight: 8, fontFamily: 'monospace' }}>
        👥 DynamoSearch
      </span>

      <nav style={{ display: 'flex', gap: 4, flex: 1 }}>
        <NavLink to="/people" style={linkStyle}>People</NavLink>
        {isAdmin && <NavLink to="/admin" style={linkStyle}>Admin</NavLink>}
      </nav>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {isAuthenticated ? (
          <>
            <span style={{ fontSize: 12, color: '#9ca3af' }}>{email}</span>
            <button
              onClick={handleSignOut}
              style={{
                fontSize: 12, padding: '5px 12px', borderRadius: 6,
                border: `1px solid ${BORDER}`, background: '#fff',
                cursor: 'pointer', color: '#374151',
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <NavLink to="/login" style={{ fontSize: 13, color: INDIGO, textDecoration: 'none' }}>
            Sign in →
          </NavLink>
        )}
      </div>
    </header>
  );
};
