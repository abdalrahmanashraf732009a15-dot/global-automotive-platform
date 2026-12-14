import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { ContactMessageCreated, ContactMessageDetail } from './contact.dto';

interface ContactMessageRow {
  id: string;
  name: string;
  email: string;
  subject: string | null;
  body: string;
  status: string;
  created_at: Date;
  handled_at: Date | null;
  handled_by: string | null;
}

@Injectable()
export class ContactService {
  constructor(private readonly db: Db) {}

  /**
   * Stores one submission. The address is lower-cased here rather than trusted from
   * the client: the table refuses an upper-case address, and "Ahmed@Example.com" and
   * "ahmed@example.com" are the same person to everyone except a string comparison.
   */
  async create(input: {
    name: string;
    email: string;
    subject?: string;
    body: string;
  }): Promise<ContactMessageCreated> {
    const rows = await this.db.query<{ id: string; status: string; created_at: Date }>(
      `INSERT INTO contact_messages (name, email, subject, body)
       VALUES ($1, $2, $3, $4)
       RETURNING id, status, created_at`,
      [input.name, input.email.toLowerCase(), input.subject ?? null, input.body],
    );
    const row = rows[0];
    return { id: row.id, status: row.status, createdAt: row.created_at.toISOString() };
  }

  async findById(id: string): Promise<ContactMessageDetail | null> {
    const rows = await this.db.query<ContactMessageRow>(
      `SELECT id, name, email, subject, body, status, created_at, handled_at, handled_by
         FROM contact_messages
        WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      subject: row.subject,
      body: row.body,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      handledAt: row.handled_at ? row.handled_at.toISOString() : null,
      handledBy: row.handled_by,
    };
  }
}
