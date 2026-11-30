# Probe transcript — MRK bulk data feeds

Agent `res_82011c8833d4ef9a` · publisher domain `mrk.ae` · 2026-11-30 · harness probe-1.0

## Agentic Resource Discovery (ARD)

- requested `https://mrk.ae/.well-known/ard.json`
- result: **invalid**
- validation error: identifier is not a urn:air:<publisher>:<namespace>:<name> URN: urn:ai:mrk.ae:data:feeds
- warning: representativeQueries should contain 2-5 examples (entry will be hard to find by search)

---
Observation only: the registry fetched public well-known paths and validated the documents against the protocol specifications. No credentials, no message exchange beyond discovery, nothing written.
