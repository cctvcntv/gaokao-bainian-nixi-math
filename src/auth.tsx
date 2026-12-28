import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiGet, apiPost } from './api';
import { regionInfo, regionLabelWithProvince, type RegionId } from './regions';

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  region: RegionId;
  province?: string;
  prefs: { user_name: string; exam_date: string; daily_minutes: string; target_score: string; region: RegionId; province?: string };
}

interface AuthCtxType {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
  logout: () => Promise<void>;
  region: RegionId;
  regionLabel: string;
}

const AuthCtx = createContext<AuthCtxType>({
  user: null, loading: true, refresh: async () => {}, setUser: () => {}, logout: async () => {}, region: 'beijing', regionLabel: '北京卷',
});

export function useAuth() { return useContext(AuthCtx); }

export function regionLabelOf(region?: string, province?: string) {
  return regionLabelWithProvince(region, province);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const d = await apiGet('/api/auth/me');
      setUser(d.user || null);
    } catch { setUser(null); }
    setLoading(false);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // 页面标题随登录账号的试卷地区变化
  useEffect(() => {
    const label = user ? regionLabelOf(user.region, user.province) : '';
    document.title = user ? `百日逆袭 · 高考数学（${label}）` : '百日逆袭 · 高考数学';
  }, [user]);

  // 任意接口返回 401 时回到登录页
  useEffect(() => {
    const fn = () => setUser(null);
    window.addEventListener('auth:unauthorized', fn);
    return () => window.removeEventListener('auth:unauthorized', fn);
  }, []);

  const logout = useCallback(async () => {
    try { await apiPost('/api/auth/logout'); } catch { /* ignore */ }
    setUser(null);
  }, []);

  const region = regionInfo(user?.region).id;
  const regionLabel = regionLabelOf(region, user?.province || user?.prefs?.province);
  return (
    <AuthCtx.Provider value={{ user, loading, refresh, setUser, logout, region, regionLabel }}>
      {children}
    </AuthCtx.Provider>
  );
}
