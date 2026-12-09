import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { ContactForm } from '@/components/public/contact-form';
import { getBusiness, to12h, WEEKDAYS } from '@/components/public/data';
import { Card } from '@/components/ui';

export const metadata: Metadata = { title: 'Contact us', description: 'Call, WhatsApp or email CALL TO FIX, or send us a message.' };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Contact us</h1>
      <p className="mt-2 text-slate-600">We usually reply within working hours on the same day.</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-slate-200" />}>
            <Details />
          </Suspense>
        </div>
        <Card className="p-6 lg:col-span-3">
          <h2 className="mb-4 text-lg font-semibold">Send us a message</h2>
          <ContactForm />
        </Card>
      </div>
    </div>
  );
}

async function Details() {
  const b = await getBusiness();
  if (!b) return <p className="text-slate-500">Contact details are temporarily unavailable.</p>;
  const Row = ({ icon: Icon, children }: { icon: typeof Phone; children: React.ReactNode }) => (
    <li className="flex gap-3"><Icon className="mt-0.5 size-5 shrink-0 text-brand-600" /><div>{children}</div></li>
  );
  return (
    <Card className="p-6">
      <ul className="space-y-4 text-sm">
        {b.phone && <Row icon={Phone}><div className="font-semibold">Telephone</div><a className="text-brand-700" href={`tel:${b.phone}`}>{b.phone}</a></Row>}
        {b.whatsapp && <Row icon={MessageCircle}><div className="font-semibold">WhatsApp</div><a className="text-brand-700" href={`https://wa.me/${b.whatsapp.replace(/\D/g, '')}`}>{b.whatsapp}</a></Row>}
        {b.email && <Row icon={Mail}><div className="font-semibold">Email</div><a className="text-brand-700" href={`mailto:${b.email}`}>{b.email}</a></Row>}
        {b.address && <Row icon={MapPin}><div className="font-semibold">Address</div>{b.address}{b.mapUrl && <> · <a className="text-brand-700" href={b.mapUrl} target="_blank" rel="noopener noreferrer">Open map</a></>}</Row>}
        <Row icon={Clock}>
          <div className="font-semibold">Operating hours</div>
          <table className="mt-1 text-slate-600">
            <tbody>
              {[6, 0, 1, 2, 3, 4, 5].map((d) => {
                const h = b.hours.find((x) => x.weekday === d);
                return (
                  <tr key={d}><td className="pr-4">{WEEKDAYS[d]}</td><td>{!h || h.isClosed ? 'Closed' : `${to12h(h.opensAt)} – ${to12h(h.closesAt)}`}</td></tr>
                );
              })}
            </tbody>
          </table>
        </Row>
      </ul>
    </Card>
  );
}
