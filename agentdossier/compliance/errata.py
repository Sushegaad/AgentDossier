"""Errata: dated corrections that the build applies and the site shows (``data/curated/errata.yaml``).

A ``retract`` entry names agents, a framework and a certificate id; :func:`apply` drops any
compliance record matching them from that agent, on every rebuild, whatever the matcher decided.
The same file renders as ``/errata/``, so no correction is silent.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from ..util import ROOT

ERRATA = ROOT / "data" / "curated" / "errata.yaml"


def load(path: Path = ERRATA) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    try:
        import yaml  # noqa: PLC0415
    except ImportError:  # pragma: no cover
        return []
    doc = yaml.safe_load(path.read_text()) or {}
    return list(doc.get("errata") or [])


def retractions(entries: list[dict[str, Any]] | None = None) -> dict[str, set[tuple[str, str]]]:
    """agent slug → {(framework, certificate_id)} to drop."""
    out: dict[str, set[tuple[str, str]]] = {}
    for e in load() if entries is None else entries:
        if e.get("kind") != "retract" or not e.get("certificate_id"):
            continue
        agents = e.get("agents") or ([e["agent"]] if e.get("agent") else [])
        for a in agents:
            out.setdefault(str(a), set()).add((str(e.get("framework") or ""), str(e["certificate_id"])))
    return out


def apply(resources: list[dict[str, Any]], entries: list[dict[str, Any]] | None = None) -> int:
    """Drop retracted records from ``compliance_raw``; returns how many were dropped."""
    table = retractions(entries)
    dropped = 0
    for res in resources:
        keys = table.get(str(res.get("slug")))
        if not keys:
            continue
        raw = res.get("compliance_raw") or []
        keep = [
            r for r in raw if (str(r.get("framework") or ""), str(r.get("certificate_id") or "")) not in keys
        ]
        dropped += len(raw) - len(keep)
        res["compliance_raw"] = keep
    return dropped
