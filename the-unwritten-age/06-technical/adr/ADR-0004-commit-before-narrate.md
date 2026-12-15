# ADR-0004 — Commit before narrate; AI output is a validated proposal

- **Status:** proposal (principle Act → Resolve → Commit → Narrate approved 2026-12-15)
- **Context:** Yumina's regenerate restores the state from before the reply (source). If the outcome is committed before the narration request, regenerating rewrites only prose.
- **Decision:** Every mechanical outcome is resolved by the core and saved (awaited) before any narration is requested. Narration carries the receipt ID; failures fall back to plain text; mechanics never wait on AI. AI judgments (`callAi`) return typed fields that the core validates as a command input. No routine movement, inventory, training, crafting or combat needs an AI call.
- **Consequences:** Gameplay works with AI turned off; narration is optional polish; AI cost per session is controllable. Confirm with TE-03 and TE-06.
