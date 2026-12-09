import { serverGet } from '@/lib/api';

export interface PublicService {
  id: string;
  name: string;
  slug: string;
  description: string;
  durationMinutes: number;
  priceType: string;
  price: number | null;
  bookingMethod: string;
  bookingSuspended: boolean;
  serviceMethods: string[];
  warrantyDays: number | null;
}
export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  imageUrl: string | null;
  equipmentCategoryId: string | null;
  services: PublicService[];
}
export interface PublicBusiness {
  name: string;
  tagline: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  mapUrl: string | null;
  currency: string;
  hoursText: string;
  hours: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }[];
  locations: { name: string; atoll: string | null; onSiteAvailable: boolean }[];
  paymentMethods: { code: string; name: string }[];
}
export interface Testimonial {
  id: string;
  rating: number;
  comment: string;
  name: string;
  island: string;
  service: string | null;
}

export const getCatalogue = () => serverGet<PublicCategory[]>('/public/catalogue');
export const getCategory = (slug: string) => serverGet<PublicCategory>(`/public/catalogue/${encodeURIComponent(slug)}`);
export const getBusiness = () => serverGet<PublicBusiness>('/public/business');
export const getTestimonials = () => serverGet<Testimonial[]>('/public/testimonials');

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function to12h(t: string) {
  const [h, m] = t.split(':').map(Number) as [number, number];
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`;
}
