import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider }        from '@tanstack/react-query';
import { PeoplePage }      from './pages/PeoplePage';
import { PeopleAdminPage } from './pages/PeopleAdminPage';
import { LoginPage }       from './pages/LoginPage';
import { ProtectedRoute }  from './components/common/ProtectedRoute';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 0 } },
});

const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <Routes>
        <Route path="/"        element={<Navigate to="/people" replace />} />
        <Route path="/people"  element={<PeoplePage />} />
        <Route path="/login"   element={<LoginPage />} />
        <Route
          path="/admin"
          element={<ProtectedRoute adminOnly><PeopleAdminPage /></ProtectedRoute>}
        />
        <Route
          path="/unauthorized"
          element={
            <div style={{ padding: 60, textAlign: 'center', color: '#9ca3af' }}>
              <div style={{ fontSize: 40, marginBottom: 16 }}>🚫</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>Access denied</div>
              <div style={{ marginTop: 8, fontSize: 14 }}>Admin access required.</div>
            </div>
          }
        />
        <Route path="*" element={<Navigate to="/people" replace />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
