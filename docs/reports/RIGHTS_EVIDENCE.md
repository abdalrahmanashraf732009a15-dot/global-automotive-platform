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

**Data: allowed.** Descriptive data, no licence applies. This is the project's own reading of what the
data is, recorded in `company-rights-status.md`; it is not a company's grant, which is why the state is
`allowed` and not `approved`.

**Images: rejected — awaiting the reviewer's email.** **3D: rejected — awaiting the reviewer's email.**

The refusal is recorded as the state of the company in the registry. The message it rests on has not
been supplied: no sender name, no role, no organisation, no subject, no date and no body is reproduced
here, because none of them is in hand. Until the email arrives, these two lines carry a status and no
quotation, and the registry marks them the same way (`awaiting_source` in `RIGHTS_EVIDENCE`).

### What has to arrive

The email itself, with its headers: sender name and role, organisation, subject, date and time with
its timezone, and the body. `docs/reports/contact-log.json` holds the empty slot for it. When it lands,
this section gets the quotation, the registry's two lines get a `source` and a `quote`, and the
`awaiting_source` marker comes off.

### What the missing email does not change

`data_rights` stays `allowed` either way: a refusal of images and 3D says nothing about descriptive
data. And a company that has refused images and 3D keeps its data and its name, which is the policy in
`company-licensing.md` §4 and in `company-rights-status.md`.

## The other nine

No answer has been recorded, and none is claimed. The permission requests themselves are not in
`contact-log.json` yet, for the same reason: the reviewer has not supplied the messages, and Order 019 §6
does not accept the manager's order as the source for one.
