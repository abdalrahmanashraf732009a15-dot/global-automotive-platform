import { Injectable, Logger } from '@nestjs/common';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { EmailTransport, OutgoingEmail } from './email.types';

/**
 * Development and test transport: appends each message as one JSON line to
 * <dir>/outbox.jsonl and logs the recipient and the subject. It opens no socket, so a
 * laptop with no mail provider still works and the reset link is readable in the file.
 *
 * The directory is outside the repository by default and is ignored by git: an outbox
 * file holds real links, and a link in a committed file is a leaked link. The log line
 * carries no body and no token for the same reason.
 */
@Injectable()
export class OutboxEmailTransport implements EmailTransport {
  readonly kind = 'outbox' as const;
  private readonly log = new Logger('EmailOutbox');

  constructor(private readonly dir: string) {}

  async send(email: OutgoingEmail): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const line = JSON.stringify({ sentAt: new Date().toISOString(), ...email });
    await appendFile(join(this.dir, 'outbox.jsonl'), `${line}\n`, 'utf8');
    this.log.log(`outbox: "${email.subject}" -> ${email.to}`);
  }
}
