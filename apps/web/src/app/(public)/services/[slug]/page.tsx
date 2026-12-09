import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { CategoryIcon } from '@/components/icons';
import { getCategory } from '@/components/public/data';
import { ServiceCard } from '@/components/public/service-card';

export async function generateMetadata({ params }: PageProps<'/services/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCategory(slug);
  return c ? { title: `${c.name} services`, description: c.description } : { title: 'Service not found' };
}

export default function CategoryPage({ params }: PageProps<'/services/[slug]'>) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-slate-200" />}>
        <Category params={params} />
      </Suspense>
    </div>
  );
}

async function Category({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCategory(slug);
  if (!c) notFound();
  return (
    <>
      <div className="flex items-center gap-4">
        <div className="grid size-14 place-items-center rounded-xl bg-brand-600 text-white"><CategoryIcon name={c.icon} className="size-7" /></div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{c.name}</h1>
          <p className="mt-1 text-slate-600">{c.description}</p>
        </div>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {c.services.map((s) => <ServiceCard key={s.id} s={s} categoryName={c.name} />)}
      </div>
    </>
  );
}
