'use client';

import { useState } from 'react';
import { ApiError } from './api';

/** Runs one mutation at a time with a busy key and a readable error message. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  async function run<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(key);
    setError(null);
    setFieldErrors({});
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError) {
        setFieldErrors(e.fieldErrors);
        const first = Object.values(e.fieldErrors)[0];
        setError(first && e.message.startsWith('Please check') ? first : e.message);
      } else setError('Something went wrong. Please try again.');
      return undefined;
    } finally {
      setBusy(null);
    }
  }
  return { busy, error, fieldErrors, run, clear: () => { setError(null); setFieldErrors({}); } };
}

/** Business timezone offset (Maldives has no daylight saving). */
export const TZ_OFFSET = '+05:00';
export const zonedIso = (date: string, time: string) => `${date}T${time}:00${TZ_OFFSET}`;
