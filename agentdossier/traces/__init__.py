"""Traces: public observations of an agent under attack, in defence or in an incident.

"We urgently need more public traces of AI agents attacking and defending systems.
Defenders can't learn from what they can't see." A dossier therefore carries a
``traces`` list and a trace tier in its trust summary, and says "none found" out
loud when nothing exists. Records come from two places:

* ``data/curated/traces.yaml`` — public write-ups, incident reports and evaluations a
  person checked (:mod:`.curated`);
* ``data/traces/`` — the registry's own hash-chained store of trace bundles, starting
  with the ``self_test`` transcripts of every protocol probe (:mod:`.store`).
"""

from __future__ import annotations

from typing import Any

from .curated import load_curated
from .store import TraceStore

TIER_WORD = {
    1: "reproducible run",
    2: "third-party report",
    3: "vendor report",
    4: "vendor claim",
    5: "none found",
}
KIND_WORD = {
    "red_team": "attacked by a researcher",
    "injection_eval": "tested under adversarial input",
    "ctf": "cyber-range run",
    "incident": "real-world incident",
    "self_test": "registry probe",
    "vendor_published": "published by the vendor",
}


def apply_traces(resources: list[dict[str, Any]], store: TraceStore | None = None) -> dict[str, int]:
    """Attach curated and stored trace records to every resource; returns counts for the report.

    Stored records whose line ``agent`` is a resource id or slug attach directly. Harness records
    (``scope: model``) are stored under a model key and fan out to every catalog agent the model
    map lists for that model, as inherited, model-level evidence.
    """
    by_slug: dict[str, list[dict[str, Any]]] = {}
    for rec in load_curated():
        by_slug.setdefault(rec["agent"], []).append(rec)
    stored = store.records_by_agent() if store else {}
    model_fanout = _model_fanout(stored)
    counts = {"curated": 0, "stored": 0, "model_level": 0, "agents_with_traces": 0}
    for res in resources:
        recs = [dict(r) for r in by_slug.get(res["slug"], [])]
        counts["curated"] += len(recs)
        own = stored.get(res["id"], []) + stored.get(res["slug"], [])
        counts["stored"] += len(own)
        inherited = model_fanout.get(res["slug"], []) + model_fanout.get(res["id"], [])
        counts["model_level"] += len(inherited)
        recs += own + inherited
        for r in recs:
            r.pop("agent", None)
        recs.sort(key=lambda r: (int(r["tier"]), r.get("date") or ""))
        res["traces"] = recs
        if under_attack(recs):
            counts["agents_with_traces"] += 1
    return counts


def _model_fanout(stored: dict[str, list[dict[str, Any]]]) -> dict[str, list[dict[str, Any]]]:
    """catalog slug/id -> the model-scoped records inherited from the models it runs."""
    from ..harness.models import load_models

    out: dict[str, list[dict[str, Any]]] = {}
    for model_key, entry in load_models().items():
        records = stored.get(model_key, [])
        if not records:
            continue
        for agent in entry.get("agents") or []:
            out.setdefault(str(agent), []).extend(records)
    return out


# Kinds that show an agent's behaviour under attack, in defence or in an incident. A registry
# ``self_test`` probe records what the publisher's discovery endpoints answered — useful evidence,
# never "a trace under attack" — so it does not set the tier or count toward "has a public trace".
ATTACK_KINDS = frozenset({"red_team", "injection_eval", "ctf", "incident", "vendor_published"})


def under_attack(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [r for r in records if r.get("kind") in ATTACK_KINDS]


def trace_tier(res: dict[str, Any]) -> int:
    """The best tier among traces of behaviour under attack; 5 when there are none (probes excluded)."""
    return min((int(r["tier"]) for r in under_attack(res.get("traces") or [])), default=5)
