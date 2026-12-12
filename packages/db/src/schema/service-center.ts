/**
 * `service_centers` — a workshop, tuner, tyre shop or detailer. services holds
 * the list the centre states; latitude and longitude are nullable because a
 * centre without verified coordinates is still a centre.
 */
export type ServiceCenter = {
  id: string;
  slug: string;
  name_en: string;
  name_ar: string | null;
  category: string;
  description: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  latitude: string | null;
  longitude: string | null;
  services: unknown | null;
  verification_status: string;
  source_url: string | null;
  source_name: string | null;
  collected_at: Date | null;
  verified_at: Date | null;
  created_at: Date;
};
