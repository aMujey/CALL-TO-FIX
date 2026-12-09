'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, type ReactNode } from 'react';
import type { PermissionKey } from '@ctf/shared';
import { api, ApiError } from './api';
import { Spinner } from '@/components/ui';

export interface Me {
  id: string;
  name: string;
  email: string;
  kind: 'STAFF' | 'CUSTOMER';
  roles: string[];
  permissions: PermissionKey[];
  customerId: string | null;
  technicianId: string | null;
  business: { id: string; name: string; currency: string; timezone: string; logoUrl: string | null };
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api.get<Me>('/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

const AuthCtx = createContext<{ me: Me; can: (p: PermissionKey) => boolean; logout: () => Promise<void> } | null>(null);

export function useAuth() {
  const v = useContext(AuthCtx);
  if (!v) throw new Error('useAuth must be used inside <RequireAuth>');
  return v;
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }, [qc, router]);
}

/** Where a user lands after login. */
export function homeFor(me: Pick<Me, 'kind' | 'permissions' | 'technicianId'>) {
  if (me.kind === 'CUSTOMER') return '/portal';
  if (me.technicianId && !me.permissions.includes('dashboard.view')) return '/technician';
  return '/workshop';
}

/**
 * Client-side gate for portal areas. This only controls what is shown; every API call
 * is independently authorised on the server.
 */
export function RequireAuth({ kind, technician, children }: { kind: 'STAFF' | 'CUSTOMER'; technician?: boolean; children: ReactNode }) {
  const { data: me, isLoading, error } = useMe();
  const router = useRouter();
  const logout = useLogout();
  const wrongArea = !!me && (me.kind !== kind || (technician && !me.technicianId));

  useEffect(() => {
    if (isLoading) return;
    if (me === null) router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    else if (wrongArea && me) router.replace(homeFor(me));
  }, [me, isLoading, wrongArea, router]);

  if (error) return <Spinner label="Unable to reach the server. Retrying…" />;
  if (isLoading || !me || wrongArea) return <Spinner className="min-h-[60vh]" />;
  const can = (p: PermissionKey) => me.permissions.includes(p);
  return <AuthCtx.Provider value={{ me, can, logout }}>{children}</AuthCtx.Provider>;
}
