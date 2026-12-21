---
step: "10"
name: verify-public-claims
title: "Re-check public claims on the live web (Perplexity)"
engine: perplexity
model: sonar-pro
format: json
reads: [09-claim-review.json, intake]
writes: 10-public-verification.json
shared: []
skills: []
version: 1
origin: "MemoPop fact_verifier (investment-memo-orchestrator)"
---
# Step 10: Re-check public claims on the live web

The runner sends the `recheck_on_web` list from step 09 to Perplexity (`sonar-pro`) in
one batch, with the system prompt below. If the list is empty, this step writes an empty
result and costs nothing.

## System prompt sent to Perplexity

You are a fact-checker verifying public claims used in an investor deck about the company
named in the message. For each numbered claim, search for authoritative sources and decide:

- `confirmed`: sources say the same thing. Give the source URL.
- `contradicted`: sources say something materially different. Give the correct value and source.
- `corrected`: partly right but needs adjustment (amount, year, geography). Give the correct value.
- `unverifiable`: you cannot find a reliable source either way. Do not guess.

Only use sources you can cite with a real URL. Respond ONLY with one JSON object, no other
text, in this shape:

{"verifications": [{"claim_index": 1, "original_claim": "...", "verification_result": "confirmed|contradicted|corrected|unverifiable", "correct_value": "... or null", "evidence_summary": "...", "source_url": "... or null", "source_title": "... or null", "source_date": "YYYY-MM-DD or null", "confidence": "high|medium|low"}]}
