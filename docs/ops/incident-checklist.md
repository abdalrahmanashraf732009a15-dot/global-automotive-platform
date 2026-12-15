# Incident checklist

Use this when something is down or behaving strangely. Work top to bottom; write
down what you see at each step. Do not skip the "what changed" question.

1. **What is actually down?** API, web, database, or only one page?
   `curl -s http://localhost:4000/health | jq .` - the `checks` array names the
   dependency that failed, with how long its probe took (see
   `docs/ops/monitoring.md`); `curl -s http://localhost:4000/health/live` says
   whether the process itself is answering. Then
   `curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/ar`
2. **When did it start?** Check the API log for the first error line and its timestamp.
3. **What changed just before?** A deploy, a migration, an env var, a dependency, a data change.
   `git log --oneline -10` on the deployed commit.
4. **Database reachable and healthy?**
   `psql "$DATABASE_URL" -c 'select 1;'` and `select count(*) from pgmigrations;`
5. **Disk and memory** `df -h`, `free -m`. A full disk breaks uploads and logs first.
6. **Rate limiting or auth storm?** Look for 429s in the log; check `AUTH_RATE_LIMIT_PER_MINUTE`.
7. **Roll back if the last deploy caused it.** Deploy the previous commit; for a bad
   migration follow `docs/ops/database-migration-and-rollback.md`.
8. **Write the timeline.** Time, symptom, cause, fix, follow-up. Attach the log lines
   with secrets removed (never paste tokens, cookies or passwords).
9. **Tell the owner what users saw**, not only what broke internally.
10. **Error reports:** a 5xx was also handed to the error tracker. With
    `SENTRY_DSN` set it is at that endpoint, tagged with `request_id` and
    `trace_id`; with it unset the same event is a line in the API log
    (`"event"`, source `http_5xx`), and the ids find the log lines around it.
