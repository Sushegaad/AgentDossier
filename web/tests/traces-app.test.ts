import { describe, expect, it } from "vitest";
import { CVE_PRESETS, DEFAULT_FILTERS, EMPTY_FILTERS, applyFilters, cveShape, filtersFromParams, filtersToParams, quarterStart, type CveRow } from "../src/lib/cve-filter";
import { EMPTY_INCIDENT_FILTERS, INCIDENT_PRESETS, TACTIC_ORDER, applyIncidentFilters, incidentFiltersFromParams, incidentFiltersToParams, incidentShape, type IncidentRow } from "../src/lib/incident-filter";
import { TACTIC_LABEL, loadIncidents, loadSourceCheck, toIncidentRow } from "../src/lib/incidents";

const inc = (over: Partial<IncidentRow>): IncidentRow => ({
  id: "TR-2026-001",
  title: "An agent did a thing",
  date: "2026-10-02",
  window: null,
  ai_role: "attacker",
  category: "incident",
  summary: "s",
  attacker: "an agent",
  defender: "a bank",
  scale: null,
  impact: null,
  tactics: ["TA0001", "TA0010"],
  atlas: [],
  owasp_agentic: [],
  sources: [{ title: "t", url: "https://a.example/", outlet: "A" }],
  machine: true,
  cves: [],
  models_named: [],
  lessons: [],
  related_agents: [],
  attention: false,
  ...over,
});
const ROWS = [inc({}), inc({ id: "TR-2026-002", date: "2026-06-11", ai_role: "target", category: "red_team", tactics: ["TA0001"], cves: ["CVE-2025-1"] }), inc({ id: "TR-2025-003", date: "2025-07-01", tactics: [], attacker: "x", defender: "Langflow users", related_agents: ["langflow-langflow"] })];

describe("traces registry model", () => {
  it("the tactic tiles cover exactly the 14 ids the site labels", () => {
    expect(TACTIC_ORDER.map((t) => t[0]).sort()).toEqual(Object.keys(TACTIC_LABEL).sort());
  });
  it("filters by role, category, tactic, month, preset and words", () => {
    const f = (over: Partial<typeof EMPTY_INCIDENT_FILTERS>) => applyIncidentFilters(ROWS, { ...EMPTY_INCIDENT_FILTERS, ...over }, "2026-10-01").map((r) => r.id);
    expect(f({ role: "target" })).toEqual(["TR-2026-002"]);
    expect(f({ category: "red_team" })).toEqual(["TR-2026-002"]);
    expect(f({ tactic: "TA0010" })).toEqual(["TR-2026-001"]);
    expect(f({ month: "2025-07" })).toEqual(["TR-2025-003"]);
    expect(f({ preset: "cve" })).toEqual(["TR-2026-002"]);
    expect(f({ preset: "new" })).toEqual(["TR-2026-001"]);
    expect(f({ q: "langflow" })).toEqual(["TR-2025-003"]);
    expect(INCIDENT_PRESETS.map((p) => p.key)).toContain("exfiltration");
  });
  it("shape counts the whole record and the url round-trips", () => {
    const s = incidentShape(ROWS);
    expect(s.first).toBe("2025-07");
    expect(s.last).toBe("2026-10");
    expect(s.roles.attacker).toBe(2);
    expect(s.tactics.TA0001).toBe(2);
    const f = { ...EMPTY_INCIDENT_FILTERS, role: "attacker" as const, tactic: "TA0001", month: "2026-10", preset: "new", q: "bank" };
    expect(incidentFiltersFromParams(new URLSearchParams(incidentFiltersToParams(f).toString()))).toEqual(f);
    expect(incidentFiltersFromParams(new URLSearchParams("role=alien&tactic=TA9999&month=x&view=nope")).role).toBeNull();
  });
  it("maps the shipped registry to rows the island can render", () => {
    const set = loadIncidents()!;
    const attention = new Set(loadSourceCheck()?.needs_attention ?? []);
    const rows = set.incidents.map((i) => toIncidentRow(i, attention));
    expect(rows.length).toBe(set.incidents.length);
    for (const r of rows) {
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.attacker.length).toBeGreaterThan(0);
      for (const t of r.tactics) expect(TACTIC_LABEL[t]).toBeTruthy();
    }
  });
});

const cve = (over: Partial<CveRow>): CveRow => ({ id: "CVE-2026-1", published: "2026-11-02", modified: "2026-11-02", severity: "CRITICAL", score: 9.8, category: "protocol", surface: ["code_execution"], products: ["mcp-remote"], product_ids: ["mcp-remote"], kev: true, status: "candidate", reviewed: false, fix: "unknown", cwe: ["CWE-78"], summary: "s", agents: 0, incidents: 0, ...over });
const CV = [cve({}), cve({ id: "CVE-2026-2", published: "2026-07-15", severity: "HIGH", kev: false, surface: ["prompt_injection"], fix: "fixed" }), cve({ id: "CVE-2024-3", published: "2024-02-01", severity: "LOW", kev: false, surface: [] })];

describe("cve registry strip and presets", () => {
  it("month and preset filters, with the quarter and the refresh date", () => {
    const f = (over: Partial<typeof EMPTY_FILTERS>) => applyFilters(CV, { ...EMPTY_FILTERS, ...over }, "2026-10-27").map((r) => r.id);
    expect(f({ month: "2026-07" })).toEqual(["CVE-2026-2"]);
    expect(f({ preset: "kev" })).toEqual(["CVE-2026-1"]);
    expect(f({ preset: "critical-quarter" })).toEqual(["CVE-2026-1"]);
    expect(f({ preset: "critical-unfixed" })).toEqual(["CVE-2026-1"]);
    expect(f({ preset: "new" })).toEqual(["CVE-2026-1"]);
    expect(quarterStart("2026-11-15")).toBe("2026-10-01");
    expect(quarterStart("2026-02-01")).toBe("2026-01-01");
    expect(CVE_PRESETS.map((p) => p.key)).toContain("prompt-injection");
  });
  it("the shape covers months from 2025, flags KEV months and fills the surface grid", () => {
    const s = cveShape(CV);
    expect(s.months[0]).toBe("2025-01");
    expect(s.months[s.months.length - 1]).toBe("2026-11");
    expect(s.earlier).toBe(1);
    expect(s.kevMonth[s.months.indexOf("2026-11")]).toBe(true);
    expect(s.severity.CRITICAL).toBe(1);
    expect(s.grid[2][0]).toBe(1); // code_execution × CRITICAL
  });
  it("month and view survive the url, and the default view is still critical", () => {
    const f = { ...DEFAULT_FILTERS, month: "2026-07", preset: "kev" };
    expect(filtersFromParams(new URLSearchParams(filtersToParams(f).toString()))).toEqual(f);
    expect(filtersFromParams(new URLSearchParams("view=bogus&month=202")).preset).toBeNull();
  });
});
