<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Authentication architecture

- Store curated external affiliate-product links in `featured_affiliate_links`, readable by signed-in users and writable only by admins through RLS; this separates the owner's product showcase from the app's referral network.

- Store dashboard roles exclusively in `public.user_roles`; only trusted operations assign roles and initial admin assignment requires a verified owner, preventing self-promotion through browser writes or metadata.
- Keep plan configuration, payment-verified subscriptions and commission settings separate; admin RLS governs configuration and an audit trigger records changes, while only trusted payment operations write subscription payment state.
- Treat stored plan quotas and commission settings as configuration until the corresponding tool/payment integration consumes them; never claim a schema change enables billing or replaces the atomic video cap.
- Store manual receiving details together in payment_settings under its existing admin-write policies; wallet configuration never confirms payment or grants access automatically.
- Public plan USDT payment dialogs read saved receiving details through the browser RLS client and confirm conversion with the owner; never equate BRL prices with USDT or infer payment from opening WhatsApp.

- Keep account-only tools under the `_authenticated` route layout, protect AI server functions with `requireSupabaseAuth`, and maintain the single root auth listener; this prevents direct access to private screens and AI calls while keeping account state consistent.
- Create missing `profiles` rows for authenticated users on first sign-in using their own RLS-scoped client; signup email confirmation does not establish a session yet.

## AI availability

- AI tools call fal.ai directly with the project's only own AI key (`FAL_KEY`, via `src/lib/fal-ai.server.ts`: OpenRouter router for text/market research, nano-banana for image edit/create, Kokoro Brazilian Portuguese for TTS, plus the fal.ai Studio) — never the Lovable AI gateway, whose free workspace credits ran out. No Gemini/OpenAI key exists in the project secrets. The text model is env-configurable (`FAL_TEXT_MODEL`, default `google/gemini-3.8-flash`). Provider errors become friendly Portuguese messages without leaking response bodies or keys. The service-only `ai_gateway_control` pause row is still checked before AI calls; clearing a stale pause requires the owner to explicitly request a new attempt.
- Talking-video generation (motion video and the legacy `criarVideo`) has no direct provider wired yet: it returns a friendly temporarily-unavailable error before reserving credits or creating a job, pointing users to the fal.ai Studio. Already-saved motion videos remain downloadable.
- Return text-generation gateway failures as an explicit error result for each tool to display rather than throwing into the preview error overlay; this keeps the tool visible when credits run out.

## Protected server calls

- Validate AI-tool access tokens against the auth service with `getUser(token)` in the project middleware; this supports both legacy and asymmetric session signatures without trusting decoded claims locally.
- Reserve fal.ai daily quota atomically through a service-role-only database RPC after validating the user, before contacting fal.ai; browser storage and concurrent requests must never bypass the cap. Read usage through owner-scoped RLS, and retain reservations after uncertain provider failures to prevent extra billable requests.

## Download generators

- Generate animated dialogue through the dedicated authenticated motion-video functions and SDK, saving owner-scoped jobs and private media; keep legacy recording and the fal.ai Studio tab separate so their rules stay unchanged.
- Compose video narration in the browser using the existing authenticated audio endpoint; preserve the full speech and hold the final frame instead of truncating longer scripts.
- Use ShareCreation for generated text and media: text opens a manual WhatsApp link, files are prepared before the user's share gesture with download fallback; opening the share menu never proves delivery.
- Keep generators in a shared GeneratorTool with per-tool protected leaf routes; only quizzes are publishable, served by id from a public route with a CSP sandbox so shared scripts cannot touch the app origin.
- Deliver synthesized audio through an authenticated raw server route with the shared AI pause check; this keeps binary audio outside RPC serialization and prevents blocked charges.
- Render conversation mockups locally and export the preview with an embedded simulation label; this keeps editable images usable without AI credits and prevents unlabeled fictitious evidence.

## Launch access and AI credits

- Every paid AI generation must reserve access and monthly credits on the server before contacting fal.ai; login alone is not a paid entitlement. Admins bypass the credit cap, while active subscribers share the launch budget in `src/lib/ai-credits.ts` until real provider costs are measured.
- Subscription status uses the database spelling `cancelled`, not `canceled`.
- Public copy must describe product research as on-demand research from public sources, with unconfirmed revenue treated as an estimate; do not claim a daily sales ranking unless a real data pipeline exists.
- Cakto events are classified by exact name in `src/lib/cakto-events.ts` (shared by webhook and claim): renewals/resumed/late-recovered extend access, only `refund`/`chargeback` revoke, `subscription_canceled` keeps access until the paid period ends, and deliveries deduplicate by `data.id` + event so retries never extend twice.
- The customer helper chat (`src/lib/ajudante.ts` + `ajudante.functions.ts`, floating `AjudanteChat` in the root route) answers pre-sale questions without login and without charging the customer's credits; it is rate-limited per IP in memory to protect the fal.ai balance, must never promise earnings or ask for passwords/codes, and escalates payment/refund/account cases to support (`SUPPORT_WHATSAPP` constant, empty until the owner defines the official number — never invent one). The panel shows the signed-in user's own subscription and monthly credits via `meuPainelStatus` (RLS-scoped, filtered by user_id; admins see full access).
