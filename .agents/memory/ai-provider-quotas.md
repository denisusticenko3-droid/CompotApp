---
name: AI provider quota
description: Current provider availability and fallback behavior for the Kompot AI assistant
---

OpenAI fallback calls can return HTTP 429 with `insufficient_quota` even when the secret is present and accepted. Gemini is the working primary provider; OpenAI text fallback, transcription, and voice synthesis require an OpenAI account with available credits. The current Gemini account exposes newer `gemini-3.6-flash`, `gemini-3.5-flash-lite`, and `gemini-flash-lite-latest` models; older `gemini-2.0-flash` can return 404.

**Why:** A direct OpenAI request was rejected for exhausted credit balance, and the old Gemini fallback list mixed unavailable model IDs with a quota-limited model. Treating either as a generic application failure hides the provider-level cause.

**How to apply:** Keep provider failures explicit in logs and user-facing copy. Do not remove the OpenAI fallback; re-test text, transcription, and voice output after the OpenAI account has usable quota.