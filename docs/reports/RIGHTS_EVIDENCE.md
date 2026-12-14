# Rights evidence

One section per company whose rights are decided, with the record each decision rests on. The
machine-readable copy is `RIGHTS_EVIDENCE` in `scripts/company/company-registry.ts`; its lines point
at this file, and `company-registry.test.ts` fails if a quote here and a quote there stop matching
character for character.

## Mercedes-Benz

Data: allowed (descriptive data, no copyright).

Images: rejected — see email from Niklas Fischer (Contract Manager Licensing, Mercedes-Benz Customer Solutions), 2026-12-09 08:26 UTC.

3D: rejected — same email.

Quote: "We are unable to support the request... Project not aligned with our licensing strategy and positioning" (Niklas Fischer, 2026-12-09).

The `...` inside the quotation is the order's elision, not this file's: the message's full text was
not in hand when this record was written, and the sentence above is the part the order carries. The
message itself, its subject line and the recipient list are in `docs/reports/contact-log.json`.

### What the email is, and what it is not

It is the company's answer to the permission request sent on 2026-12-08. It decides two rights —
images and 3D models — and says nothing about the descriptive data, which stays because facts the
manufacturer publishes carry no licence to refuse.

It is not a licence, and the refusal is not a statement that the data is licensed: `data_rights` is
`allowed`, not `approved`, for exactly that reason. `docs/architecture/company-licensing.md` writes
out the difference.

### Provenance

The email is recorded here from Order 015 §0.3 and §قرار 6 (manager, 14 Dec 2026). This branch has no
mailbox, no send log and no message-id: the sender, his role, the organisation, the date and the
decision sentence are as the order states them, and the full message body was not in hand. If the
original message is ever attached, this section gets the message-id and the body, and the quote stops
being an elided one.

## The other nine

No answer has been recorded. Their permission requests went out on 2026-12-08 (Order 015 §0.3), which
is why every one of them is `contacted` with an `outreach_date` and none has a `response_date`.
