# Rights evidence

One section per company whose rights are decided, with the record each decision rests on. The
machine-readable copy is `RIGHTS_EVIDENCE` in `scripts/company/company-registry.ts`; its lines point
at this file, and `company-registry.test.ts` fails if a quote here and a quote there stop matching
character for character.

Two documents stand behind the record, and both are cited:

- `docs/architecture/company-licensing.md` (WP9) — the four rights classes and the general policy: what
  data, images, 3D models, names and logos each need.
- `docs/architecture/company-rights-status.md` (WP10) — the five states the registry records, why
  `allowed` is one of them, and the Mercedes-Benz case in the registry's own words.

## Mercedes-Benz

**Data: allowed** — per Owner order (2026-12-12). The order treats the descriptive data as facts the
manufacturer publishes, so no licence applies to it. It is the project's own decision, recorded in
`company-rights-status.md`, and it is not a company's grant — which is why the state is `allowed` and
not `approved`.

The email does not talk about data at all. It answers a request about 3D models, images and trademarks,
so it neither grants nor refuses the descriptive data, and nothing in it is cited for the data right.

**Images: rejected** — the same email, from Niklas Fischer, Contract Manager Licensing at Mercedes-Benz
Customer Solutions GmbH, 2026-12-09 06:26:25 UTC. Source: `docs/reports/contact-log.json` →
`responses[0]` (Gmail id `1a2597b67d01ff38`).

**3D models: rejected** — the same email. Source: `docs/reports/contact-log.json` → `responses[0]`.

The sentence both refusals rest on is the refusal itself, not the signature that follows it:

> Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.

### The email

| Field    | Value                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------- |
| From     | `niklas.fischer@mercedes-benz.com` — Niklas Fischer, Contract Manager Licensing                    |
| Company  | Mercedes-Benz Customer Solutions GmbH                                                              |
| Received | 2026-12-09 06:26:25 UTC (08:26:25 Africa/Cairo)                                                    |
| Subject  | AW: Permission request: Mercedes-Benz 3D models, images and trademarks for a car catalogue website |
| Covers   | 3D models, images, trademarks                                                                      |

The body, in full and unedited. The quoted thread and the footer are not part of it.

> Dear Mr. Ashraf,
>
> Thank you very much for reaching out to us and for your interest in Mercedes-Benz.
>
> We truly appreciate your enthusiasm for our brand and the effort you are putting into your project.
>
> Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.
>
> However, we would be happy to keep your inquiry on file and may reach out to you should a suitable opportunity arise in the future.
>
> Thank you once again for your interest and understanding. We wish you every success with your project.
>
> Mit freundlichen Grüßen/Kind regards,
> Niklas Fischer
>
> Mercedes-Benz Customer Solutions GmbH
> Vertragsmanagement Lizenzen/ Contract Manager licensing

**The reply is a refusal.** The paragraph that keeps the inquiry "on file" is a courtesy, not a
permission and not a promise: it grants nothing, and it is quoted here in full because a record that
drops it would misrepresent the answer.

### What the email decides, and what it does not

It decides two rights — images and 3D models — and it covers the trademarks with them. It does not
decide the descriptive data: the reply answers a request about models, images and trademarks and says
nothing about data. `data_rights` stays `allowed` on the project's own reading, never on this email.

### Where the record comes from

`docs/reports/contact-log.json`: the reply's headers, its id and its body, and the 37 messages that went
out with their times and addresses. The reviewer supplied both on the i2i channel on 14 Dec 2026, and
this branch has no mailbox of its own to check them against — the files say so where they hold the
record. Nothing here cites this file as its own source.

## The other nine

No answer has been recorded. Their permission requests are in `docs/reports/contact-log.json` with the
time and the address of each, and none of them has a `response_date` in the registry.
