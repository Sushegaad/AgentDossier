// The Traces registry's browser-side model: the slim row the /traces/ island renders, the filters the
// strip and chips set, and the pure functions behind them. No Node imports; vitest pins the behaviour.
import type { AiRole } from "./incidents";

export interface IncidentRow {
  id: string;
  title: string;
  date: string;
  window: string | null;
  ai_role: AiRole;
  category: "red_team" | "injection_eval" | "incident" | "ctf";
  summary: string;
  attacker: string;
  defender: string;
  scale: string | null;
  impact: string | null;
  tactics: string[];
  atlas: string[];
  owasp_agentic: string[];
  sources: Array<{ title: string; url: string; outlet: string | null }>;
  /** published by the weekly machine review (reviewer "model: …") */
  machine: boolean;
  cves: string[];
  models_named: Array<{ name: string; role: AiRole }>;
  lessons: string[];
  related_agents: string[];
  /** a source link moved or no longer answers (the weekly re-check) */
  attention: boolean;
}

/** The 14 ATT&CK Enterprise tactics in kill-chain order, with the two-letter tile used on the page. */
export const TACTIC_ORDER: Array<[id: string, name: string, tile: string]> = [
  ["TA0043", "Reconnaissance", "RC"],
  ["TA0042", "Resource Development", "RD"],
  ["TA0001", "Initial Access", "IA"],
  ["TA0002", "Execution", "EX"],
  ["TA0003", "Persistence", "PE"],
  ["TA0004", "Privilege Escalation", "PR"],
  ["TA0005", "Defense Evasion", "DE"],
  ["TA0006", "Credential Access", "CA"],
  ["TA0007", "Discovery", "DI"],
  ["TA0008", "Lateral Movement", "LM"],
  ["TA0009", "Collection", "CO"],
  ["TA0011", "Command and Control", "C2"],
  ["TA0010", "Exfiltration", "XF"],
  ["TA0040", "Impact", "IM"],
];
export const TACTIC_NAME: Record<string, string> = Object.fromEntries(TACTIC_ORDER.map((t) => [t[0], t[1]]));
export const TACTIC_TILE: Record<string, string> = Object.fromEntries(TACTIC_ORDER.map((t) => [t[0], t[2]]));
/** OWASP Top 10 for Agentic Applications — short names (browser-safe copy). */
export const OWASP_AGENTIC: Record<string, string> = {
  ASI01: "Agent goal hijack",
  ASI02: "Tool misuse and exploitation",
  ASI03: "Identity and privilege abuse",
  ASI04: "Agentic supply chain vulnerabilities",
  ASI05: "Unexpected code execution",
  ASI06: "Memory and context poisoning",
  ASI07: "Insecure inter-agent communication",
  ASI08: "Cascading failures",
  ASI09: "Human–agent trust exploitation",
  ASI10: "Rogue agents",
};
export const ROLE_ORDER: AiRole[] = ["attacker", "target", "defender"];
export const ROLE_WORD: Record<AiRole, string> = { attacker: "agent as attacker", target: "agent as target", defender: "agent as defender" };
export const CATEGORY_WORD: Record<IncidentRow["category"], string> = { incident: "Real-world incident", red_team: "Red-team disclosure", injection_eval: "Injection evaluation", ctf: "CTF" };
export const CATEGORIES = Object.keys(CATEGORY_WORD) as IncidentRow["category"][];

export interface IncidentFilters {
  q: string;
  role: AiRole | null;
  category: IncidentRow["category"] | null;
  tactic: string | null;
  month: string | null;
  preset: string | null;
}
export const EMPTY_INCIDENT_FILTERS: IncidentFilters = { q: "", role: null, category: null, tactic: null, month: null, preset: null };

/** Named views above the table; each is a shareable link (?view=<key>). */
export const INCIDENT_PRESETS: Array<{ key: string; label: string; test: (r: IncidentRow, lastRefresh: string) => boolean }> = [
  { key: "attacker", label: "Agent as attacker", test: (r) => r.ai_role === "attacker" },
  { key: "red-team", label: "Red-team disclosures", test: (r) => r.category === "red_team" },
  { key: "exfiltration", label: "Exfiltration", test: (r) => r.tactics.includes("TA0010") },
  { key: "cve", label: "Named a CVE", test: (r) => r.cves.length > 0 },
  { key: "new", label: "New since last refresh", test: (r, last) => r.date >= last },
];

export function applyIncidentFilters(rows: IncidentRow[], f: IncidentFilters, lastRefresh: string): IncidentRow[] {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const preset = f.preset ? INCIDENT_PRESETS.find((p) => p.key === f.preset) : null;
  return rows.filter((r) => {
    if (f.role && r.ai_role !== f.role) return false;
    if (f.category && r.category !== f.category) return false;
    if (f.tactic && !r.tactics.includes(f.tactic)) return false;
    if (f.month && !r.date.startsWith(f.month)) return false;
    if (preset && !preset.test(r, lastRefresh)) return false;
    if (!terms.length) return true;
    const hay = `${r.id} ${r.title} ${r.attacker} ${r.defender} ${r.models_named.map((m) => m.name).join(" ")} ${r.cves.join(" ")} ${r.related_agents.join(" ")}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

/** Counts for the strip, over the whole registry (the strip shows the shape of the record, not of the selection). */
export function incidentShape(rows: IncidentRow[]) {
  const dates = rows.map((r) => r.date.slice(0, 7)).sort();
  const first = dates[0] ?? "2025-01";
  const last = dates[dates.length - 1] ?? first;
  const roles = Object.fromEntries(ROLE_ORDER.map((x) => [x, rows.filter((r) => r.ai_role === x).length])) as Record<AiRole, number>;
  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, rows.filter((r) => r.category === c).length])) as Record<IncidentRow["category"], number>;
  const tactics = Object.fromEntries(TACTIC_ORDER.map((t) => [t[0], rows.filter((r) => r.tactics.includes(t[0])).length])) as Record<string, number>;
  return { first, last, roles, categories, tactics };
}

export function incidentFiltersToParams(f: IncidentFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.role) p.set("role", f.role);
  if (f.category) p.set("category", f.category);
  if (f.tactic) p.set("tactic", f.tactic);
  if (f.month) p.set("month", f.month);
  if (f.preset) p.set("view", f.preset);
  return p;
}

export function incidentFiltersFromParams(p: URLSearchParams): IncidentFilters {
  const role = p.get("role");
  const category = p.get("category");
  const tactic = p.get("tactic");
  const month = p.get("month") ?? "";
  const view = p.get("view");
  return {
    q: p.get("q") ?? "",
    role: ROLE_ORDER.includes(role as AiRole) ? (role as AiRole) : null,
    category: CATEGORIES.includes(category as IncidentRow["category"]) ? (category as IncidentRow["category"]) : null,
    tactic: tactic && tactic in TACTIC_NAME ? tactic : null,
    month: /^\d{4}-\d{2}$/.test(month) ? month : null,
    preset: view && INCIDENT_PRESETS.some((x) => x.key === view) ? view : null,
  };
}
