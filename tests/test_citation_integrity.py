"""Matching must not let a brand's registry row stand in for the vendor (ERR-2026-001)."""

from __future__ import annotations

from agentdossier.compliance import errata, fedramp
from agentdossier.compliance.matching import entity_match_strict, match


def test_alias_never_scores_the_offering():
    # The bug: "Slack" (an alias of Salesforce) was prepended to the product and contained in the offering.
    m = match("Salesforce", "Salesforce Agentforce", "Slack Technologies", "Slack")
    assert m.decision == "drop" and m.product_score is not None and m.product_score < 0.5
    # Same-entity spellings still vouch for the entity, and the real offering still matches.
    assert match("Salesforce", "Salesforce Agentforce", "Salesforce, Inc.", "Agentforce").decision == "accept"
    assert match("AWS", "Amazon Bedrock", "Amazon Web Services", "Amazon Bedrock").decision == "accept"
    # A brand matching its own offering still works (MuleSoft row for a MuleSoft agent).
    assert match("Salesforce", "MuleSoft Anypoint", "MuleSoft", "Anypoint Platform").decision == "accept"


def test_strict_entity_allows_spellings_not_brands():
    assert entity_match_strict("AWS", "Amazon Web Services") >= 0.85
    assert entity_match_strict("Salesforce", "Salesforce, Inc.") >= 0.85
    assert entity_match_strict("Salesforce", "Slack Technologies") < 0.85
    assert entity_match_strict("Salesforce", "MuleSoft") < 0.85


def test_inherited_authorization_requires_the_vendor_itself():
    products = [
        {
            "id": "FR-SLACK",
            "csp": "Slack Technologies",
            "cso": "GovSlack",
            "impact_level": "High",
            "status": "FedRAMP Authorized",
        },
        {
            "id": "FR-SF",
            "csp": "Salesforce",
            "cso": "Government Cloud Plus",
            "impact_level": "High",
            "status": "FedRAMP Authorized",
        },
    ]
    best = fedramp.best_vendor_authorization("Salesforce", products)
    assert best and best[0]["id"] == "FR-SF"
    assert fedramp.best_vendor_authorization("Salesforce", products[:1]) is None


def test_errata_retraction_drops_the_record_on_rebuild():
    entries = [
        {
            "id": "ERR-T",
            "kind": "retract",
            "agents": ["acme-bot"],
            "framework": "fedramp",
            "certificate_id": "FR1",
        }
    ]
    res = [
        {
            "slug": "acme-bot",
            "compliance_raw": [
                {"framework": "fedramp", "certificate_id": "FR1"},
                {"framework": "soc2", "certificate_id": "X"},
            ],
        },
        {"slug": "other", "compliance_raw": [{"framework": "fedramp", "certificate_id": "FR1"}]},
    ]
    assert errata.apply(res, entries) == 1
    assert [r["certificate_id"] for r in res[0]["compliance_raw"]] == ["X"]
    assert len(res[1]["compliance_raw"]) == 1
    # the shipped file parses and every retract entry names agents and a certificate
    for e in errata.load():
        assert e["id"].startswith("ERR-") and e["date"] and e["kind"] in {"retract", "correct", "note"}
        if e["kind"] == "retract":
            assert e.get("agents") and e.get("certificate_id")
