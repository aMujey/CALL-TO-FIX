import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight, BellRing, CalendarCheck, ClipboardCheck, FileCheck2, MessageCircle, Phone, QrCode, ShieldCheck, Smartphone, Star, Truck, Wrench,
} from 'lucide-react';
import { CategoryIcon } from '@/components/icons';
import { getBusiness, getCatalogue, getTestimonials } from '@/components/public/data';
import { buttonClass } from '@/components/ui/styles';

const STEPS = [
  { icon: Smartphone, title: 'Register & add your equipment', text: 'Create a free account and add your bike, AC or appliance once. Every item gets its own ID and QR code.' },
  { icon: CalendarCheck, title: 'Book or request a service', text: 'Pick an available time instantly, or send us the problem with photos and we confirm a slot.' },
  { icon: ClipboardCheck, title: 'We inspect and quote', text: 'Our technician inspects it and you approve the quotation online before any chargeable work starts.' },
  { icon: Truck, title: 'Track it until it is fixed', text: 'Follow every step in your portal, get notified when it is ready, and keep the full service history.' },
];

const WHY = [
  { icon: FileCheck2, title: 'Approve before we charge', text: 'Clear digital quotations. No extra chargeable work without your approval.' },
  { icon: BellRing, title: 'Live repair updates', text: 'See when your equipment is received, inspected, repaired and ready.' },
  { icon: QrCode, title: 'Complete service history', text: 'Every repair, part and invoice stays linked to your equipment for life.' },
  { icon: ShieldCheck, title: 'Repair warranty', text: 'Warranty on workmanship and replaced parts, tracked automatically.' },
  { icon: CalendarCheck, title: 'Maintenance reminders', text: 'We remind you when your AC, bike or generator is due for servicing.' },
  { icon: Wrench, title: 'Workshop or on-site', text: 'Bring it in, have us come to you, or use collection and delivery.' },
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-white">
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_20%_20%,#f97316_0,transparent_35%),radial-gradient(circle_at_80%_0,#5998ff_0,transparent_40%)]" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2 lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/20">
              <span className="size-1.5 rounded-full bg-accent-400" /> Malé · Hulhumalé · Villimalé
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Your Trusted Partner for <span className="text-accent-400">Repair &amp; Maintenance.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-200">
              From motorbikes to home appliances and air conditioning systems, CALL TO FIX makes maintenance simple, convenient and reliable.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/book" className={buttonClass('accent', 'lg')}>
                Book a service <ArrowRight className="size-4" />
              </Link>
              <Link href="/services" className={buttonClass('secondary', 'lg', 'bg-white/10 text-white border-white/30 hover:bg-white/20')}>
                Explore services
              </Link>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="rounded-2xl bg-white/95 p-5 text-slate-900 shadow-2xl ring-1 ring-white/20">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your repair</div>
                  <div className="font-bold">Split AC · Living room</div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">Ready for collection</span>
              </div>
              <ol className="mt-4 space-y-3 text-sm">
                {['Service request received', 'Technician assigned', 'Inspection completed', 'Quotation approved', 'Repair & testing', 'Ready'].map((s, i) => (
                  <li key={s} className="flex items-center gap-3">
                    <span className={`grid size-6 place-items-center rounded-full text-xs font-bold ${i < 5 ? 'bg-brand-600 text-white' : 'bg-accent-500 text-white'}`}>{i + 1}</span>
                    <span className={i < 5 ? 'text-slate-600' : 'font-semibold'}>{s}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs text-slate-400">Illustration of the customer portal timeline.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6" aria-labelledby="services-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="services-heading" className="text-3xl font-bold tracking-tight">What we fix</h2>
            <p className="mt-2 text-slate-600">One trusted team for the equipment you rely on every day.</p>
          </div>
          <Link href="/services" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
            All services →
          </Link>
        </div>
        <Suspense fallback={<div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-slate-200" />)}</div>}>
          <CategoryGrid />
        </Suspense>
      </section>

      <section className="bg-white py-16" aria-labelledby="how-heading">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 id="how-heading" className="text-center text-3xl font-bold tracking-tight">How it works</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-slate-600">No phone tag, no lost paperwork. Everything about your repair in one place.</p>
          <ol className="mt-10 grid gap-6 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-xl border border-slate-200 p-5">
                <span className="absolute -top-3 left-5 rounded-full bg-accent-500 px-2 text-xs font-bold text-white">Step {i + 1}</span>
                <s.icon className="size-8 text-brand-600" aria-hidden />
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6" aria-labelledby="why-heading">
        <h2 id="why-heading" className="text-3xl font-bold tracking-tight">Why choose CALL TO FIX</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {WHY.map((w) => (
            <div key={w.title} className="flex gap-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                <w.icon className="size-5" aria-hidden />
              </div>
              <div>
                <h3 className="font-semibold">{w.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{w.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="book" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-accent-500 px-6 py-10 text-white sm:px-10 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Need something fixed?</h2>
            <p className="mt-2 max-w-xl text-accent-50">Book a slot online in under two minutes. For anything unusual, send us the details and we will get back to you.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/book" className={buttonClass('secondary', 'lg', 'border-0 text-accent-700')}>
              Book a service
            </Link>
            <Suspense fallback={null}>
              <QuickContact />
            </Suspense>
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <Testimonials />
      </Suspense>
      <div className="h-16" />
    </>
  );
}

async function CategoryGrid() {
  const cats = (await getCatalogue()) ?? [];
  if (!cats.length) return <p className="mt-8 text-slate-500">Our service list is being updated. Please contact us.</p>;
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cats.map((c) => (
        <Link key={c.id} href={`/services/${c.slug}`} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
          <div className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700 group-hover:bg-brand-600 group-hover:text-white">
            <CategoryIcon name={c.icon} className="size-6" aria-hidden />
          </div>
          <h3 className="mt-4 font-semibold">{c.name}</h3>
          <p className="mt-1 line-clamp-2 text-sm text-slate-600">{c.description}</p>
          <p className="mt-3 text-xs font-semibold text-brand-700">{c.services.length} services →</p>
        </Link>
      ))}
    </div>
  );
}

async function QuickContact() {
  const b = await getBusiness();
  if (!b) return null;
  return (
    <>
      {b.whatsapp && (
        <a href={`https://wa.me/${b.whatsapp.replace(/\D/g, '')}`} className={buttonClass('secondary', 'lg', 'border-white/40 bg-transparent text-white hover:bg-white/10')}>
          <MessageCircle className="size-4" /> WhatsApp
        </a>
      )}
      {b.phone && (
        <a href={`tel:${b.phone}`} className={buttonClass('secondary', 'lg', 'border-white/40 bg-transparent text-white hover:bg-white/10')}>
          <Phone className="size-4" /> Call us
        </a>
      )}
    </>
  );
}

async function Testimonials() {
  const t = (await getTestimonials()) ?? [];
  if (!t.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6" aria-labelledby="t-heading">
      <h2 id="t-heading" className="text-3xl font-bold tracking-tight">What our customers say</h2>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {t.map((x) => (
          <figure key={x.id} className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex gap-0.5 text-accent-500" aria-label={`${x.rating} out of 5 stars`}>
              {Array.from({ length: x.rating }).map((_, i) => <Star key={i} className="size-4 fill-current" />)}
            </div>
            <blockquote className="mt-3 text-sm text-slate-700">“{x.comment}”</blockquote>
            <figcaption className="mt-4 text-sm font-semibold">
              {x.name} <span className="font-normal text-slate-500">· {x.island}{x.service ? ` · ${x.service}` : ''}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
