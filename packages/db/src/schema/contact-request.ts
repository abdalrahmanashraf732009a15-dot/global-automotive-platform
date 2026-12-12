import type { ContactRequestStatus, ContactRequestType } from './verification.js';

/**
 * `contact_requests` — a message from the contact form, a general enquiry or a
 * report that a record is wrong. user_id is set when the sender was signed in,
 * and the name and email are always kept so a reply does not depend on an account.
 */
export type ContactRequest = {
  id: string;
  type: ContactRequestType;
  user_id: string | null;
  name: string;
  email: string;
  subject: string | null;
  message: string;
  related_variant_id: string | null;
  related_part_id: string | null;
  status: ContactRequestStatus;
  admin_notes: string | null;
  created_at: Date;
  updated_at: Date;
};
