import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CategoryIcon } from '@/components/icons';
import { getCatalogue } from '@/components/public/data';
import { ServiceCard } from '@/components/public/service-card';

export const metadata: Metadata = {
  title: 'Services',
  description: 'AC servicing, motorbike repairs, washing machine and appliance repairs, and industrial equipment maintenance in the Maldives.',
};

export default function ServicesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Our services</h1>
      <p className="mt-2 max-w-2xl text-slate-600">Choose a service to book a time or send us a request. Prices shown are starting prices; the final price is confirmed in your quotation.</p>
      <Suspense fallback={<div className="mt-10 h-96 animate-pulse rounded-xl bg-slate-200" />}>
        <Catalogue />
      </Suspense>
    </div>
  );
}

async function Catalogue() {
  const cats = (await getCatalogue()) ?? [];
  return (
    <>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Categories">
        {cats.map((c) => (
          <a key={c.id} href={`#${c.slug}`} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium hover:border-brand-300">
            <CategoryIcon name={c.icon} className="size-4 text-brand-600" /> {c.name}
          </a>
        ))}
      </nav>
      {cats.map((c) => (
        <section key={c.id} id={c.slug} className="mt-12 scroll-mt-24">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-lg bg-brand-50 text-brand-700"><CategoryIcon name={c.icon} className="size-5" /></div>
            <div>
              <h2 className="text-xl font-bold"><Link href={`/services/${c.slug}`} className="hover:text-brand-700">{c.name}</Link></h2>
              <p className="text-sm text-slate-600">{c.description}</p>
            </div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {c.services.map((s) => <ServiceCard key={s.id} s={s} categoryName={c.name} />)}
          </div>
        </section>
      ))}
    </>
  );
}
