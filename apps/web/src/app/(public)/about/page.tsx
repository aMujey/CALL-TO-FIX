import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { buttonClass } from '@/components/ui/styles';

export const metadata: Metadata = { title: 'About us', description: 'CALL TO FIX is a multi-service repair and maintenance business in the Maldives.' };

const COMMITMENTS = [
  'Honest diagnosis and a written quotation before chargeable work',
  'Qualified technicians for each type of equipment',
  'Genuine or quality-tested spare parts, recorded on every job',
  'Warranty on our workmanship and replaced parts',
  'Clear updates at every stage of the repair',
  'Complete digital service history for each item you own',
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">About CALL TO FIX</h1>
      <p className="mt-4 text-lg text-slate-700">
        CALL TO FIX is a multi-service repair and maintenance business. We service, troubleshoot, repair and install motorbikes and scooters,
        air conditioning systems, washing machines and dryers, household appliances, and industrial equipment such as pumps, motors and generators.
      </p>
      <h2 className="mt-10 text-xl font-bold">Our objective</h2>
      <p className="mt-2 text-slate-700">
        To make maintenance simple. Instead of phone calls, paper job cards and guesswork, every customer can book online, approve quotations,
        follow their repair in real time and keep a permanent record of every service carried out on their equipment.
      </p>
      <h2 className="mt-10 text-xl font-bold">Our commitments</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {COMMITMENTS.map((c) => (
          <li key={c} className="flex gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm"><CheckCircle2 className="size-5 shrink-0 text-emerald-600" />{c}</li>
        ))}
      </ul>
      <div className="mt-10 flex gap-3">
        <Link href="/book" className={buttonClass('accent', 'lg')}>Book a service</Link>
        <Link href="/contact" className={buttonClass('secondary', 'lg')}>Contact us</Link>
      </div>
    </div>
  );
}
