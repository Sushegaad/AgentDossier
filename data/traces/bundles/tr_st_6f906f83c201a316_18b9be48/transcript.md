# Probe transcript — 01010101 Evidence Receipt

Agent `res_6f906f83c201a316` · publisher domain `01010101.ai` · 2026-12-28 · harness probe-1.0

## Agent2Agent (A2A)

- requested `https://01010101.ai/.well-known/agent-card.json`
- result: **verified**
- declared version: 1.0 (card 1.0.0)
- signed: no
- skills advertised: Capability Map checks, SwitchCheck switch credentials, A2A discovery and guidance (pilot)

## Agentic Resource Discovery (ARD)

- requested `https://01010101.ai/.well-known/ai-catalog.json`
- result: **invalid**
- validation error: manifest must be an object with an 'entries' array (ardManifest)

---
Observation only: the registry fetched public well-known paths and validated the documents against the protocol specifications. No credentials, no message exchange beyond discovery, nothing written.
