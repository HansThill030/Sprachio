# A05.2 — Isolated AI backend candidate (not deployed)

This folder is a review package, not a migration or production configuration. The existing gemini-proxy and frontend endpoints remain unchanged. Vercel may build the branch automatically; that build does not prove a Supabase deployment or activate or test this function. Do not send real student content from a preview using production credentials.

## Entrypoint
`supabase/functions/gemini-proxy-v2/index.ts` requires explicit staging opt-in, HTTPS allowed origins and a configured model. Credentials are environment-only; never add them to source, frontend, CI logs or preview assets. There is no automatic provider fallback. Use a provider stub during integration testing. Keep the gateway's JWT verification enabled where compatible, and independently verify the caller through Auth as the handler does.

All POST requests require a valid caller token, JSON body, explicit operation and a request UUID generated once per logical generation. Reusing the same UUID must never regenerate a response. Examples are synthetic.

| Operation | Required body fields (in addition to request_id, operation, max_tokens) | Access |
|---|---|---|
| practice | prompt; optional images [{mimeType,data}] | Authenticated non-anonymous user |
| assignment_generation | class_id, prompt | Teacher/admin owning the class |
| school_correction | delivery_id | Teacher/admin owning the class, current delivery is em_correcao_ia, task belongs to class |

The school route loads the delivery and task using user-scoped RLS queries. It does not accept a school prompt from the client. School feedback is validated as a preliminary JSON draft; the candidate does NOT write the delivery, approve feedback or release it to the student. The arbitrary practice route must not be used by the school correction controller; a malicious user can still submit their own arbitrary text to practice, but no other student's data is read through that route.

## Quota
The review SQL creates a separate non-exposed schema and a service-role-only SECURITY INVOKER RPC. It records only request/user IDs, date, operation and reserved output tokens. Within a transaction a global date row is locked before checking the per-user ledger and recording the reservation. Duplicate IDs are rejected; reservation is charged even if the provider fails, preventing replay after an ambiguous response. No prompt, photo, model output or email is persisted by the ledger.

Staging defaults chosen for review: 40 invocations and 120,000 reserved output tokens per user/day (UTC), 400 invocations and 1,200,000 reserved output tokens globally/day. These are capacity controls, **not a hard monetary cap**, and the existing production quota is unaffected. Actual model prices, input tokens/images, thinking tokens, per-provider budget alerts and cross-endpoint cost must be addressed before cutover. The separate ledger begins empty; reconcile existing usage and revoke/bypass-proof the old production endpoint at cutover. Define a retention/deletion policy for IDs before real usage. New UUID per accepted new generation, not per retry of an uncertain write.

## Staging validation gate
1. Create isolated Supabase/local environment only after authorization; use synthetic accounts and no production credentials/data. No Supabase CLI, Deno or Postgres binary was available in the authoring workspace, so files are drafts, not applied migrations.
2. Review and apply the SQL review script on staging only; validate grants, RLS, RPC response, actual parallel reservations (including across UTC midnight) and the SQL rollback test. Check token-cap cases separately and verify service_role privileges; no query to production data.
3. Deploy candidate function ONLY to staging with configured gateway/auth, allowed origin, sandbox model or stub and server environment. Verify actual Auth payload and legacy publishable/anon key compatibility. Test adapter timeout and body limits, image full decoder/format validity (only magic/header checks currently), and output validation.
4. Adapt all existing clients to the operation contract in staging, including photos, practice, classroom generation, history coaching; no production URL switch. Test model quality and supported levels A2/B1/C1. Review chosen bounds with teachers.
5. Before final school integration, implement a transactional lease/fencing token for delivery state, prevent legacy/raw client updates to AI status/feedback, validate role/class at operation start and completion, and design recovery for stuck states. The current candidate only protects generation, not delivery state. Add idempotent finalization/recovery and human review separate from AI draft. Test replay with altered IDs, permission revocation and concurrent manual review.
6. Reconcile quota across endpoints and enforce actual spend monitoring. Review provider data terms, school/minor privacy, data retention and incident procedure. Do not publish until G0/G5 and security approval.

## Tests
`node tests/ai-proxy-v2.mjs`: 41 request/adapter and static SQL contracts with fakes. SQL transaction and locking reasoning are not a live PostgreSQL test. `ai_quota_contract_test.sql` is a proposed rollback-only test for clean staging; has not run. Existing test files execute separately.
