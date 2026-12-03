# Demo script (2 minutes)

Setup once: `docker compose up -d` (or any PostgreSQL 16), `pnpm install`, `pnpm db:migrate:deploy`, `pnpm db:seed`, start the API (`pnpm --filter @gap/api dev`) and web (`pnpm --filter @gap/web dev`).

1. **0:00 Cars list, Arabic.** Open `/ar/cars`. Say: five cars, each from a manufacturer document, page is right to left. Click the language link to show English.
2. **0:30 Car detail.** Open the MX-5. Point to the source link and retrieval date under the numbers. Point to the value shown as "not published by the manufacturer": we never fill a number we cannot source.
3. **0:50 Licence rule.** Say: no photo shows until its licence is approved; the API drops media and lowers the level if a licence is withdrawn (tested).
4. **1:10 API.** Open `http://localhost:4000/docs`. Show `/vehicles` and `/auth/login`. Say: password stored with Argon2id, refresh token only in an HttpOnly cookie, rate limit returns 429.
5. **1:30 Studio.** Open `/en/studio`. Orbit the coupe, switch LOD 0 to 2, read the triangle count. Say plainly: generic CC-BY models, a test of the pipeline, frame rate not yet measured on real devices.
6. **1:50 Proof.** Show the green CI run and `docs/STAGE-02-COMPLETION-REPORT.md`. Status: not approved, the owner decides.
