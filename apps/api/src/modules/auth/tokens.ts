import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { Response, CookieOptions } from 'express';
import { config } from '../../core/config.js';

export const ACCESS_COOKIE = 'ctf_at';
export const REFRESH_COOKIE = 'ctf_rt';

const secret = () => new TextEncoder().encode(config().JWT_SECRET);

export interface AccessPayload {
  sub: string;
  bid: string;
  kind: 'STAFF' | 'CUSTOMER';
}

export async function signAccessToken(p: AccessPayload): Promise<string> {
  return new SignJWT({ bid: p.bid, kind: p.kind })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(p.sub)
    .setIssuedAt()
    .setIssuer('call-to-fix')
    .setExpirationTime(`${config().ACCESS_TOKEN_TTL_MIN}m`)
    .sign(secret());
}

export async function verifyAccessToken(token: string): Promise<AccessPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: 'call-to-fix', algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string' || typeof payload.bid !== 'string') return null;
    return { sub: payload.sub, bid: payload.bid as string, kind: payload.kind as AccessPayload['kind'] };
  } catch {
    return null;
  }
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function baseCookie(): CookieOptions {
  const c = config();
  return { httpOnly: true, secure: c.COOKIE_SECURE, sameSite: 'lax', domain: c.COOKIE_DOMAIN || undefined };
}

export function setAuthCookies(res: Response, access: string, refresh: string) {
  const c = config();
  res.cookie(ACCESS_COOKIE, access, { ...baseCookie(), path: '/', maxAge: c.ACCESS_TOKEN_TTL_MIN * 60_000 });
  res.cookie(REFRESH_COOKIE, refresh, {
    ...baseCookie(),
    path: '/api/v1/auth',
    maxAge: c.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: '/api/v1/auth' });
}
