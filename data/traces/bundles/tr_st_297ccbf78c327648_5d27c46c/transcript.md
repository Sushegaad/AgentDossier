# Probe transcript — MRK Real Estate Brokers

Agent `res_297ccbf78c327648` · publisher domain `mrk.ae` · 2026-12-21 · harness probe-1.0

## Agentic Resource Discovery (ARD)

- requested `https://mrk.ae/.well-known/ard.json`
- result: **invalid**
- manifest entries: 4
- validation error: entries[0]: identifier is not a urn:air:<publisher>:<namespace>:<name> URN: urn:ai:mrk.ae:server:dubai-property
- validation error: entries[1]: identifier is not a urn:air:<publisher>:<namespace>:<name> URN: urn:ai:mrk.ae:api:public
- validation error: entries[2]: identifier is not a urn:air:<publisher>:<namespace>:<name> URN: urn:ai:mrk.ae:knowledge:llms
- validation error: entries[3]: identifier is not a urn:air:<publisher>:<namespace>:<name> URN: urn:ai:mrk.ae:data:feeds

---
Observation only: the registry fetched public well-known paths and validated the documents against the protocol specifications. No credentials, no message exchange beyond discovery, nothing written.
