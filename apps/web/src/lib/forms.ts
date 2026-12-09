import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api';

/** Copy server-side field errors onto a react-hook-form form; returns the general message. */
export function applyServerErrors<T extends FieldValues>(e: unknown, setError: UseFormSetError<T>): string {
  if (e instanceof ApiError) {
    for (const [k, v] of Object.entries(e.fieldErrors)) setError(k as Path<T>, { type: 'server', message: v });
    return e.message;
  }
  return 'Something went wrong. Please try again.';
}
