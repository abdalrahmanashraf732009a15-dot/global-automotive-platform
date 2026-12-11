# Demo script (2 minutes)

> **خلاصة عربية:** سكربت عرض تجريبي مدته دقيقتان يمر على قائمة السيارات وصفحة السيارة وقاعدة الترخيص والـAPI والاستوديو ولوحة القياس، وينتهي بأدلة CI.

Setup once: `docker compose up -d` (or any PostgreSQL 16), `pnpm install`, `pnpm db:migrate:deploy`, `pnpm db:seed`, start the API (`pnpm --filter @gap/api dev`) and web (`pnpm --filter @gap/web dev`).

1. **0:00 Cars list, Arabic.** Open `/ar/cars`. Say: five cars, each from a manufacturer document, page is right to left, brand chips read fully. Click the language link to show English.
2. **0:25 Car detail.** Open the MX-5. Point to the power line: value, unit and the source link with its retrieval date. Point to a value shown as "not published by the manufacturer": we never fill a number we cannot source.
3. **0:45 Licence rule.** Say: no photo shows until its licence is approved; the API drops media and lowers the level if a licence is withdrawn (tested, 51 of 51 database tests green in CI).
4. **1:00 API.** Open `http://localhost:4000/docs`. Show `/vehicles` and `/auth/login`. Say: password stored with Argon2id, refresh token only in an HttpOnly cookie, rate limit returns 429.
5. **1:15 Studio.** Open `/en/studio`. Orbit the coupe. Switch the paint (the swatches in the left panel), switch the wheels, switch the HDRI environment, then drag the quality override from Auto to Low and back. Say: every switch is live in the viewport.
6. **1:40 Measure.** Open the Measure panel. Say: the numbers here are measured on this machine and labelled EMULATED where a browser emulation stands in for a real phone; real-device numbers are the owner's to record with `docs/measurements/OWNER_STEPS.md`.
7. **1:55 Proof.** Show the green CI run and `docs/STAGE-02-COMPLETION-REPORT.md`. Status: not approved, the owner decides.
