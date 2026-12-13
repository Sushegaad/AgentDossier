// The incident registry (data/curated/incidents.yaml): public traces of AI agents attacking or
// defending systems, one record per real, sourced event. Loaded at build time, rendered as the
// Traces section's registry index and per-incident pages, and exported as JSON and STIX 2.1.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { load as yamlLoad } from "js-yaml";
import type { IncidentRow } from "./incident-filter";

export type AiRole = "attacker" | "defender" | "target";

export interface IncidentSource {
  title: string;
  url: string;
  date?: string | null;
  outlet?: string | null;
}
export interface TimelineEntry {
  date: string;
  text: string;
  tier?: number | null;
  source?: string | null;
}
export interface NamedModel {
  name: string;
  role: AiRole;
  note?: string | null;
}
export interface Incident {
  id: string;
  status: "published" | "placeholder";
  title: string;
  date: string;
  window?: string | null;
  summary: string;
  ai_role: AiRole;
  category?: "red_team" | "injection_eval" | "incident" | "ctf";
  attacker: { description: string; models?: string[] };
  defender: { description: string; models?: string[] };
  scale?: string | null;
  impact?: string | null;
  tactics?: string[];
  /** MITRE ATLAS technique ids (AML.Txxxx) */
  atlas?: string[];
  /** OWASP Top 10 for Agentic Applications ids (ASI01–ASI10) */
  owasp_agentic?: string[];
  timeline?: TimelineEntry[];
  lessons?: string[];
  models_named?: NamedModel[];
  related_agents?: string[];
  /** Official CVE ids the incident concerns (schema `cves`). */
  cves?: string[];
  vendor_response?: string | null;
  sources: IncidentSource[];
  reviewer?: string | null;
  checked_on?: string | null;
  specimen?: boolean;
}
export interface IncidentSet {
  version: string;
  collected_on: string;
  collected_by: string;
  incidents: Incident[];
}

/** MITRE ATT&CK tactic ids → short labels, for the ones the registry uses. */
export const TACTIC_LABEL: Record<string, string> = {
  TA0043: "Reconnaissance",
  TA0042: "Resource Development",
  TA0001: "Initial Access",
  TA0002: "Execution",
  TA0003: "Persistence",
  TA0004: "Privilege Escalation",
  TA0005: "Defense Evasion",
  TA0006: "Credential Access",
  TA0007: "Discovery",
  TA0008: "Lateral Movement",
  TA0009: "Collection",
  TA0010: "Exfiltration",
  TA0011: "Command and Control",
  TA0040: "Impact",
};

export const AI_ROLE_WORD: Record<AiRole, string> = {
  attacker: "agent was the attacker",
  defender: "agent defended",
  target: "agent was the target",
};

let cached: IncidentSet | null | undefined;

export function loadIncidents(): IncidentSet | null {
  if (cached !== undefined) return cached;
  const path = resolve(process.env.INCIDENTS ?? "../data/curated/incidents.yaml");
  try {
    const doc = yamlLoad(readFileSync(path, "utf8")) as IncidentSet;
    doc.incidents = (doc.incidents ?? []).filter((i) => i.status === "published");
    // newest first everywhere the registry is listed; ids break ties (dates may load as Date objects)
    doc.incidents.sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id.localeCompare(a.id));
    cached = doc;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") cached = null;
    else throw e;
  }
  return cached;
}

/** The scout's candidates file (data/curated/incident_candidates.yaml): what the weekly scout found and
 *  what the machine review did with it. The site shows the scout and review dates. */
export interface CandidateSummary {
  /** candidates not yet read (the page could not be fetched); retried next week */
  awaiting: number;
  scoutedOn: string | null;
  sourcesChecked: number;
  sourcesFailed: string[];
  /** the last machine review: date and model */
  reviewedOn: string | null;
  reviewedBy: string | null;
}

let cachedCandidates: CandidateSummary | null | undefined;

export function loadCandidates(): CandidateSummary | null {
  if (cachedCandidates !== undefined) return cachedCandidates;
  const path = resolve(process.env.INCIDENT_CANDIDATES ?? "../data/curated/incident_candidates.yaml");
  try {
    const doc = yamlLoad(readFileSync(path, "utf8")) as {
      scouted_on?: string | null;
      sources_checked?: number;
      sources_failed?: string[];
      reviewed_on?: string | null;
      reviewed_by?: string | null;
      candidates?: Array<{ status?: string }>;
    };
    cachedCandidates = {
      awaiting: (doc.candidates ?? []).filter((c) => c.status === "new").length,
      scoutedOn: doc.scouted_on ? String(doc.scouted_on) : null,
      sourcesChecked: doc.sources_checked ?? 0,
      sourcesFailed: doc.sources_failed ?? [],
      reviewedOn: doc.reviewed_on ? String(doc.reviewed_on) : null,
      reviewedBy: doc.reviewed_by ? String(doc.reviewed_by).replace(/^model:\s*/, "") : null,
    };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") cachedCandidates = null;
    else throw e;
  }
  return cachedCandidates;
}

/** The weekly source re-check (data/curated/incident_source_check.json): whether each incident's
 *  source links still answer. Informational — it never changes an incident. */
export type SourceStatus = "ok" | "moved" | "gone" | "unverified" | "error";
export interface SourceCheckLine {
  url: string;
  status: SourceStatus;
  http: number;
  final_url?: string;
  error?: string;
}
export interface SourceCheck {
  checked_on: string;
  incidents_checked: number;
  sources_checked: number;
  summary: Record<SourceStatus, number>;
  needs_attention: string[];
  incidents: Record<string, SourceCheckLine[]>;
}

let cachedCheck: SourceCheck | null | undefined;

export function loadSourceCheck(): SourceCheck | null {
  if (cachedCheck !== undefined) return cachedCheck;
  const path = resolve(process.env.INCIDENT_SOURCE_CHECK ?? "../data/curated/incident_source_check.json");
  try {
    cachedCheck = JSON.parse(readFileSync(path, "utf8")) as SourceCheck;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") cachedCheck = null;
    else throw e;
  }
  return cachedCheck;
}

/** The re-check line for one source URL of one incident, if the report has it. */
export function sourceStatus(incidentId: string, url: string): SourceCheckLine | null {
  return loadSourceCheck()?.incidents[incidentId]?.find((l) => l.url === url) ?? null;
}

export const SOURCE_STATUS_WORD: Record<SourceStatus, string> = {
  ok: "answers",
  moved: "moved to another site",
  gone: "no longer there (404)",
  unverified: "could not be verified (bot wall)",
  error: "did not answer",
};

/** True when the row was published by the weekly machine review rather than a person. */
/** OWASP Top 10 for Agentic Applications (2026) — short names for the ids a record carries. */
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
export const ATLAS_URL = (id: string) => `https://atlas.mitre.org/techniques/${id}`;
export const OWASP_AGENTIC_URL = "https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications/";

/** Where else this incident may be recorded — outbound, so the registry indexes rather than duplicates. */
export function elsewhere(inc: Incident): Array<{ name: string; url: string; note: string }> {
  const q = encodeURIComponent(inc.title.slice(0, 80));
  return [
    { name: "AI Incident Database", url: `https://incidentdatabase.ai/apps/discover/?s=${q}`, note: "search the AIID for this event" },
    { name: "MITRE ATLAS case studies", url: "https://atlas.mitre.org/studies", note: "adversarial-ML case studies" },
    { name: "MITRE ATT&CK", url: "https://attack.mitre.org/tactics/enterprise/", note: "the tactics this record uses" },
  ];
}

export function machineReviewed(inc: Incident): boolean {
  return !!inc.reviewer && /^model:/i.test(inc.reviewer);
}

export function incidentSlug(id: string): string {
  return id.toLowerCase();
}

export function incidentById(slug: string): Incident | null {
  return loadIncidents()?.incidents.find((i) => incidentSlug(i.id) === slug.toLowerCase()) ?? null;
}

/** Incidents that name a catalog agent (by slug), for the dossier cross-link. */
export function incidentsForAgent(agentSlug: string): Incident[] {
  return (loadIncidents()?.incidents ?? []).filter((i) => (i.related_agents ?? []).includes(agentSlug));
}

/** A STIX 2.1 bundle for one incident: an incident SDO, attack-pattern per tactic, and the
 *  attacker/defender identities, with the sources as external references. Minimal but valid shape. */
export function toStix(inc: Incident): Record<string, unknown> {
  const now = `${inc.date}T00:00:00.000Z`;
  const refs = inc.sources.map((s) => ({ source_name: s.outlet ?? "source", url: s.url, description: s.title }));
  const idOf = (kind: string, seed: string) => `${kind}--${uuidFrom(inc.id + kind + seed)}`;
  const attacker = {
    type: "identity",
    spec_version: "2.1",
    id: idOf("identity", "attacker"),
    created: now,
    modified: now,
    name: inc.attacker.description,
    roles: ["attacker"],
  };
  const defender = {
    type: "identity",
    spec_version: "2.1",
    id: idOf("identity", "defender"),
    created: now,
    modified: now,
    name: inc.defender.description,
    roles: ["defender"],
  };
  // Tactics are x-mitre-tactic objects, as in the ATT&CK STIX data; attack-pattern is reserved for
  // techniques (T####), which the registry does not assign.
  const tactics = (inc.tactics ?? []).map((t) => ({
    type: "x-mitre-tactic",
    spec_version: "2.1",
    id: idOf("x-mitre-tactic", t),
    created: now,
    modified: now,
    name: TACTIC_LABEL[t] ?? t,
    x_mitre_shortname: (TACTIC_LABEL[t] ?? t).toLowerCase().replace(/\s+/g, "-"),
    external_references: [{ source_name: "mitre-attack", external_id: t, url: `https://attack.mitre.org/tactics/${t}/` }],
  }));
  const incident = {
    type: "incident",
    spec_version: "2.1",
    id: idOf("incident", "root"),
    created: now,
    modified: now,
    name: inc.title,
    description: inc.summary,
    external_references: [
      { source_name: "AgentDossier", external_id: inc.id, url: `https://sushegaad.github.io/AgentDossier/traces/${incidentSlug(inc.id)}/` },
      ...(inc.atlas ?? []).map((id) => ({ source_name: "mitre-atlas", external_id: id, url: ATLAS_URL(id) })),
      ...(inc.owasp_agentic ?? []).map((id) => ({ source_name: "owasp-agentic-top-10", external_id: id, url: OWASP_AGENTIC_URL })),
      ...refs,
    ],
  };
  return {
    type: "bundle",
    id: `bundle--${uuidFrom(inc.id)}`,
    objects: [incident, attacker, defender, ...tactics],
  };
}

/** Deterministic UUIDv5-ish id from a string (so a rebuild yields stable STIX ids without a dep). */
function uuidFrom(s: string): string {
  let h = 0x811c9dc5;
  const out: number[] = [];
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < s.length; j++) h = Math.imul(h ^ s.charCodeAt(j) ^ i, 0x01000193) >>> 0;
    out.push(h & 0xff);
  }
  out[6] = (out[6] & 0x0f) | 0x50;
  out[8] = (out[8] & 0x3f) | 0x80;
  const hex = out.map((b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

/** The slim row the /traces/ island renders (build time → props). */
export function toIncidentRow(inc: Incident, attention: Set<string>): IncidentRow {
  return {
    id: inc.id,
    title: inc.title,
    date: String(inc.date),
    window: inc.window ?? null,
    ai_role: inc.ai_role,
    category: inc.category ?? "incident",
    summary: inc.summary,
    attacker: inc.attacker?.description ?? "",
    defender: inc.defender?.description ?? "",
    scale: inc.scale ?? null,
    impact: inc.impact ?? null,
    tactics: inc.tactics ?? [],
    atlas: inc.atlas ?? [],
    owasp_agentic: inc.owasp_agentic ?? [],
    sources: (inc.sources ?? []).map((s) => ({ title: s.title, url: s.url, outlet: s.outlet ?? null })),
    machine: machineReviewed(inc),
    cves: inc.cves ?? [],
    models_named: (inc.models_named ?? []).map((m) => ({ name: m.name, role: m.role })),
    lessons: inc.lessons ?? [],
    related_agents: inc.related_agents ?? [],
    attention: attention.has(inc.id),
  };
}
