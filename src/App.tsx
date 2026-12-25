import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from './api';
import type { User } from './types';
import Library from './pages/Library';
const EditorPage = lazy(() => import('./pages/EditorPage'));

type SessionValue = {
  user: User | null;
  loading: boolean;
  switchAccount: (userId: string) => Promise<void>;
  createDemoAccount: (name: string) => Promise<void>;
};

const SessionContext = createContext<SessionValue>({
  user: null,
  loading: true,
  switchAccount: async () => {},
  createDemoAccount: async () => {},
});

export function useSession(): SessionValue {
  return useContext(SessionContext);
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((r) => {
        if (!cancelled) setUser(r.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const switchAccount = useCallback(async (userId: string) => {
    const r = await api.switchAccount(userId);
    setUser(r.user);
  }, []);

  const createDemoAccount = useCallback(async (name: string) => {
    const r = await api.createDemoAccount(name);
    setUser(r.user);
  }, []);

  const value = useMemo(
    () => ({ user, loading, switchAccount, createDemoAccount }),
    [user, loading, switchAccount, createDemoAccount]
  );

  if (loading) {
    return (
      <div className="boot" role="status">
        Loading workspace…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="boot" role="alert">
        No demo account is available. Run <code>npm run db:migrate &amp;&amp; npm run db:seed</code>{' '}
        first.
      </div>
    );
  }

  return (
    <SessionContext.Provider value={value}>
      <Routes>
        <Route path="/documents" element={<Library />} />
        <Route path="/documents/:id" element={<Suspense fallback={<div className="boot" role="status">Loading editor…</div>}><EditorPage /></Suspense>} />
        <Route path="*" element={<Navigate to="/documents" replace />} />
      </Routes>
    </SessionContext.Provider>
  );
}
