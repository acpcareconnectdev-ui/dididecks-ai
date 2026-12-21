---
name: image-layout
description: Repair approved image placement and accessibility failures while preserving the exact source asset identity.
phases: [visual]
retrieval_purposes: []
allowed_tools: []
---
# Image layout repair

- Keep the exact approved source asset unless the diagnostic identifies the binding itself as failed.
- Repair framing with object-fit, object-position, aspect ratio, frame geometry, and nearby layout allocation.
- Add concise accessibility text only when required; accessibility text must not introduce new factual claims.
- Never fetch, generate, substitute, or infer a replacement image.
- Preserve all unrelated slide content, evidence bindings, and brand roles.
