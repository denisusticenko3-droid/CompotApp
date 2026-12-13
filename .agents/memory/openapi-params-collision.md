---
name: OpenAPI params collision with path+query
description: When an endpoint has BOTH a path param AND query params, Orval emits *Params in both generated/api.ts (Zod) and generated/types/ (TS interface), causing TS2308.
---

## Rule
Never put both path parameters AND query parameters on the same endpoint in OpenAPI spec.

**Why:** Orval generates `<OperationIdPascal>Params` for the combined params object and emits it from both `generated/api.ts` (Zod schema) and `generated/types/` (TypeScript interface). The `lib/api-zod` barrel re-exports both with `export *`, causing a TS2308 duplicate export error.

**How to apply:** When you need both a path param (e.g. `{telegramId}`) and query params (e.g. `limit`), move the path param into the query string instead:
- Change `/chat/history/{telegramId}` → `/chat/history?telegramId=...&limit=...`
- Orval then generates ONE unified `*Params` type — no collision.

This is analogous to the request body naming rule but applies to path+query param combinations.
