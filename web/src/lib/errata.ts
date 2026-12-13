// Errata (data/curated/errata.yaml): dated corrections. The build drops retracted evidence records
// from the dossiers it renders — so a retraction takes effect on the next deploy, not the next weekly
// catalog rebuild — and /errata/ renders the whole file.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { load as yamlLoad } from "js-yaml";
import type { Resource } from "./types";

export interface Erratum {
  id: string;
  date: string;
  agents?: string[];
  kind: "retract" | "correct" | "note";
  framework?: string | null;
  certificate_id?: string | null;
  what_we_said: string;
  what_is_true: string;
  how_it_happened?: string | null;
  fix?: string | null;
  reported_by?: string | null;
}

let cached: Erratum[] | undefined;

export function loadErrata(): Erratum[] {
  if (cached) return cached;
  const path = resolve(process.env.ERRATA ?? "../data/curated/errata.yaml");
  if (!existsSync(path)) return (cached = []);
  const doc = yamlLoad(readFileSync(path, "utf8")) as { errata?: Erratum[] } | null;
  cached = (doc?.errata ?? []).map((e) => ({ ...e, date: String(e.date) })).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return cached;
}

/** slug → set of "framework:certificate_id" retracted for that agent. */
export function retractions(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const e of loadErrata()) {
    if (e.kind !== "retract" || !e.certificate_id) continue;
    for (const a of e.agents ?? []) {
      if (!out.has(a)) out.set(a, new Set());
      out.get(a)!.add(`${e.framework ?? ""}:${e.certificate_id}`);
    }
  }
  return out;
}

/** The resource with retracted evidence removed. The index.json summary row is the weekly build's; it follows at the next refresh. */
export function applyErrata(res: Resource): Resource {
  const keys = retractions().get(res.slug);
  if (!keys || !res.compliance) return res;
  const kept = res.compliance.filter((ev) => !keys.has(`${ev.framework ?? ""}:${ev.certificate_id ?? ""}`));
  if (kept.length === res.compliance.length) return res;
  return { ...res, compliance: kept, errata: loadErrata().filter((e) => (e.agents ?? []).includes(res.slug)).map((e) => e.id) };
}

export function errataFor(slug: string): Erratum[] {
  return loadErrata().filter((e) => (e.agents ?? []).includes(slug));
}
