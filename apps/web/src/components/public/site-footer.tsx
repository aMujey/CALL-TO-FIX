import Link from 'next/link';
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Logo } from '@/components/logo';
import { getBusiness, getCatalogue } from './data';

export async function SiteFooter() {
  const [b, cats] = await Promise.all([getBusiness(), getCatalogue()]);
  return (
    <footer className="mt-auto bg-brand-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            {b?.tagline ?? 'Your Trusted Partner for Repair & Maintenance.'} Motorbikes, air conditioning, washing machines, home appliances and industrial equipment.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Services</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {(cats ?? []).map((c) => (
              <li key={c.id}>
                <Link href={`/services/${c.slug}`} className="hover:text-white">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Contact</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {b?.phone && (
              <li className="flex items-center gap-2"><Phone className="size-4" /><a href={`tel:${b.phone}`} className="hover:text-white">{b.phone}</a></li>
            )}
            {b?.whatsapp && (
              <li className="flex items-center gap-2"><MessageCircle className="size-4" /><a href={`https://wa.me/${b.whatsapp.replace(/\D/g, '')}`} className="hover:text-white">WhatsApp</a></li>
            )}
            {b?.email && (
              <li className="flex items-center gap-2"><Mail className="size-4" /><a href={`mailto:${b.email}`} className="hover:text-white">{b.email}</a></li>
            )}
            {b?.address && <li className="flex items-center gap-2"><MapPin className="size-4" />{b.address}</li>}
            {b?.hoursText && <li className="text-slate-400">{b.hoursText}</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
          <span>© {b?.name ?? 'CALL TO FIX'}. All rights reserved.</span>
          <span className="flex gap-4">
            <Link href="/login" className="hover:text-slate-300">Customer login</Link>
            <Link href="/login?staff=1" className="hover:text-slate-300">Staff login</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
