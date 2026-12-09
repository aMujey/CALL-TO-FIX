import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookGate } from './book-gate';

export const metadata: Metadata = { title: 'Book a service' };

export default function BookPage() {
  return (
    <Suspense fallback={null}>
      <BookGate />
    </Suspense>
  );
}
