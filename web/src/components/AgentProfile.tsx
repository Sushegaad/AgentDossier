import { useEffect, useState } from "react";
import { BASE, fetchResourceByIdOrSlug } from "../lib/data";
import { beforeYouDeploy, type BeforeYouDeploy } from "../lib/deploy";
import { COMPONENT_LABELS, COMPONENT_MAX, DOMAIN_PROFILES, PROFILES, bestDomain, evidenceGroups, gdprPanel, protocolLines, provenance, tierCounts, tierRange, type EvidenceRow, type Mark } from "../lib/dossier";
import { IDENTITY_EVIDENCE, IDENTITY_LABEL, IDENTITY_WORD, NEWS_TAG_LABEL, TRACE_KIND_WORD, TRACE_TIER_WORD, RISK_TAGS, domainLabel, fmtDate, frameworkName, underAttack, variantLabel } from "../lib/labels";
import { SEVERITY_WORD, SURFACE_LABEL } from "../lib/cve-filter";
import type { CveLink } from "../lib/cves";
import type { Resource } from "../lib/types";
import ShortlistButton from "./ShortlistButton";

const MARK: Record<Mark | "you", { glyph: string; color: string }> = {
  found: { glyph: "✔", color: "var(--ink)" },
  claimed: { glyph: "○", color: "var(--ink)" },
  missing: { glyph: "–", color: "var(--muted)" },
  issue: { glyph: "⚠", color: "var(--danger)" },
  you: { glyph: "☐", color: "var(--accent-ink)" },
};

/** The dossier (mockup 1g). Static for the public demo (resource prop), client-rendered on self-hosted instances (id from the URL). */
export default function AgentProfile({
  resource,
  id,
  shortlist = "island",
  deploy,
  comparison,
  cves,
  cveProducts = [],
}: {
  resource?: Resource;
  id?: string;
  shortlist?: "island" | "static";
  /** computed at build time with the reference set; client-rendered instances compute it without */
  deploy?: BeforeYouDeploy;
  /** link to the worked comparison this agent appears in */
  comparison?: { href: string; title: string } | null;
  /** the CVE registry's links to this agent, newest first (build time); undefined when the registry is not available */
  cves?: CveLink[];
  /** listed-product ids behind those links, for the "all CVEs" link */
  cveProducts?: string[];
}) {
  const [res, setRes] = useState<Resource | null | undefined>(resource);
  useEffect(() => {
    if (resource) return;
    const ident = id ?? new URL(window.location.href).searchParams.get("id");
    if (!ident) {
      setRes(null);
      return;
    }
    fetchResourceByIdOrSlug(ident).then(setRes);
  }, [resource, id]);
  if (res === undefined) return <p className="muted">Loading dossier…</p>;
  if (res === null) return <p className="notice warn">No such agent in this catalog.</p>;

  const best = bestDomain(res);
  const others = Object.entries(res.domains ?? {})
    .filter(([d, e]) => e.rank && d !== best?.[0])
    .sort((a, b) => (a[1].rank ?? 999) - (b[1].rank ?? 999))
    .slice(0, 3);
  const groups = evidenceGroups(res);
  const rows = [...groups.agent, ...groups.vendor];
  const gdpr = gdprPanel(res);
  const byd = deploy ?? beforeYouDeploy(res, null);
  const issueUrl = `https://github.com/Sushegaad/AgentDossier/issues/new?title=${encodeURIComponent(`Correction: ${res.name}`)}&body=${encodeURIComponent(
    `Record: ${res.id} (${res.slug})\nDossier: ${BASE}/agents/${res.slug}/\n\nWhat is wrong or missing:\n\nSource that shows the correct information (URL):\n`,
  )}`;
  const prov = provenance(res);
  const protoLines = protocolLines(res);
  const protoCount = `${protoLines.filter((l) => ["verified", "claimed"].includes(l.status)).length} / 3`;
  const news = res.news ?? [];
  const issues = res.issues;
  const allTraces = [...(res.traces ?? [])].sort((a, b) => a.tier - b.tier || b.date.localeCompare(a.date));
  // behaviour under attack / in defence / in an incident; the registry's own endpoint probes are shown apart
  const traces = underAttack(allTraces);
  const probes = allTraces.filter((t) => t.kind === "self_test");
  const cveKev = (cves ?? []).filter((c) => c.kev).length;
  const cveSevere = (cves ?? []).filter((c) => c.severity === "CRITICAL" || c.severity === "HIGH").length;
  const traceTier = (traces.length ? Math.min(...traces.map((t) => t.tier)) : 5) as 1 | 2 | 3 | 4 | 5;
  const checked = !!(res.news_checked || res.security);
  const link = res.url ? (/^https?:/.test(res.url) ? res.url : `https://${res.url}`) : null;
  const kind = res.license && /commercial|proprietary|service/i.test(res.license) ? "commercial" : res.license ? res.license : res.resource_type.replace(/_/g, " ");
  const profileName = best ? (DOMAIN_PROFILES[best[0]] ?? best[1].profile ?? "general") : "general";
  const weights = PROFILES[profileName] ?? PROFILES.general;
  const comps = res.components ?? (best?.[1] as { components?: Record<string, number | null> })?.components ?? null;
  const asOf = (res.compliance?.[0]?.retrieved_at ?? res.last_seen ?? res.first_seen ?? "").slice(0, 10);
  const jurisdictions = new Set<string>();
  for (const c of res.compliance ?? []) {
    if (["fedramp", "hipaa", "hitrust", "nist_ai_rmf"].includes(c.framework)) jurisdictions.add("US");
    if (["gdpr", "eu_ai_act"].includes(c.framework)) jurisdictions.add("EU");
    if (["uk_gdpr", "cyber_essentials", "uk_us_data_bridge"].includes(c.framework)) jurisdictions.add("UK");
  }

  return (
    <article>
      <div className="row small muted" style={{ justifyContent: "space-between", padding: "4px 0 12px" }}>
        <span>
          {best ? (
            <>
              <a href={`${BASE}/domains/${best[0]}/`} style={{ color: "var(--muted)" }}>
                {domainLabel(best[0])} Top 100
              </a>{" "}
              / #{best[1].rank ?? "–"}
            </>
          ) : (
            <>Discovered resource</>
          )}
          {res.scope === "private" && <> · private catalog{res.tenant ? ` · ${res.tenant}` : ""}</>}
        </span>
        <span>ARD = Agentic Resource Discovery · A2A = Agent2Agent · MCP = Model Context Protocol</span>
      </div>

      <header className="split" style={{ borderBottom: "2px solid var(--ink)", paddingBottom: "32px" }}>
        <div>
          <div className="eyebrow">
            {res.category ?? res.resource_type.replace(/_/g, " ")} · {kind}
            {res.deployment ? ` · ${res.deployment}` : ""}
          </div>
          <h1 style={{ marginTop: "6px", fontSize: "clamp(2rem, 4.5vw, 3rem)" }}>{res.name}</h1>
          <p className="body" style={{ marginTop: "14px", maxWidth: "60ch", fontSize: "1.05rem" }}>
            {res.description ?? ""} {res.vendor && <>Publisher: {res.vendor}.</>}
            {others.length > 0 && <> Also ranked in {others.map(([d, e]) => `${domainLabel(d)} (#${e.rank})`).join(", ")}.</>}
          </p>
          <div className="row" style={{ marginTop: "20px", gap: "12px" }}>
            {link && (
              <a className="btn primary" href={link} rel="noopener">
                Vendor page ↗
              </a>
            )}
            <a className="btn" href={`${BASE}/compare/?ids=${res.slug}`}>
              + Compare
            </a>
            {shortlist === "island" ? (
              <ShortlistButton id={res.id} slug={res.slug} name={res.name} vendor={res.vendor} />
            ) : (
              // the public dossier ships no React at all; a tiny script in the page wires this button
              <button type="button" className="btn" data-shortlist-id={res.id} data-slug={res.slug} data-name={res.name} data-vendor={res.vendor ?? ""} aria-pressed="false">
                ☆ Shortlist
              </button>
            )}
            <a className="btn" href={`${BASE}/catalog/agents/${res.id}.json`}>
              Export JSON
            </a>
          </div>
        </div>
        <div style={{ borderTop: "2px solid var(--rule)" }}>
          <div className="row" style={{ justifyContent: "space-between", padding: "12px 0 8px" }}>
            <span className="label">Trust profile</span>
            <span className="tiny muted">as of {asOf || "this build"}</span>
          </div>
          <TrustRow k="Publisher" v={<>{IDENTITY_WORD[res.identity.tier]} · {IDENTITY_LABEL[res.identity.tier]}{res.identity.evidence.length > 0 && <span className="muted"> — {res.identity.evidence.map((e) => IDENTITY_EVIDENCE[e] ?? e).join("; ")}</span>}</>} t={IDENTITY_WORD[res.identity.tier]} />
          <TrustRow k="Compliance" v={tierCounts(res)} t={tierRange(res)} />
          <TrustRow
            k="Security"
            v={
              cves
                ? cves.length === 0
                  ? <>No CVE linked to this agent in the <a href={`${BASE}/cves/`}>CVE registry</a> — none linked in the products checked, not a finding</>
                  : <><a href="#cves">{cves.length} CVE{cves.length === 1 ? "" : "s"} linked</a> in the registry{cveKev ? ` · ${cveKev} exploited in the wild (KEV)` : ""}{cveSevere ? ` · ${cveSevere} critical/high` : ""} · newest {cves[0].published}</>
                : res.security
                  ? `NVD keyword search for "${res.name}": ${res.security.cves === 0 ? "no CVE" : `${res.security.cves} result${res.security.cves === 1 ? "" : "s"} — may include unrelated products`} · checked ${fmtDate(res.security.checked_at)}`
                  : "Not checked in this build"
            }
            t={cves ? (cves.length ? (cveKev ? "KEV" : "linked") : "none") : res.security ? "keyword" : "–"}
          />
          <TrustRow
            k="Protocols"
            v={
              <span style={{ display: "grid", gap: "2px" }}>
                {protoLines.map((l) => (
                  <span key={l.key}>
                    {l.name} <b>{l.word}</b>
                    {l.why && <span className="muted"> — {l.why}</span>}
                    {l.evidenceUrl && (
                      <>
                        {" "}
                        <a href={l.evidenceUrl} rel="noopener">source</a>
                      </>
                    )}
                  </span>
                ))}
              </span>
            }
            t={protoCount}
          />
          <TrustRow k="Traces" v={traces.length ? `${traces.length} public trace${traces.length === 1 ? "" : "s"} · best: ${TRACE_TIER_WORD[traceTier]}${traces.some((t) => t.observed?.egress) ? " · data left the environment in at least one" : ""}` : "None found — nobody has published what this agent does under attack"} t={traceTier === 5 ? "none" : `T${traceTier}`} />
          <TrustRow k="Issues found" v={issues && checked ? `${issues.regulator_actions} regulator actions · ${issues.incidents} incidents · ${issues.withdrawn_certificates} withdrawn certificates${cves ? " · CVEs: see Security" : ` · ${issues.cves} CVEs`}` : "Not checked in this build"} t="links only" last />
          {res.identity.tier > 2 && rows.some((r) => r.mark !== "missing") && (
            <p className="tiny muted" style={{ marginTop: "10px" }}>
              Publisher unconfirmed: the evidence below is shown but not counted in the governance score, because nothing yet ties this listing to {res.vendor ?? "the vendor"} beyond {res.identity.evidence.map((e) => IDENTITY_EVIDENCE[e] ?? e).join("; ") || "the name"}. A vendor-domain page, marketplace listing, ARD manifest or A2A card would confirm it.
            </p>
          )}
        </div>
      </header>

      {res.errata && res.errata.length > 0 && (
        <p className="notice warn" style={{ marginTop: "16px" }} role="note">
          <b>Corrected.</b> {res.errata.length === 1 ? "An evidence record" : `${res.errata.length} evidence records`} once shown here {res.errata.length === 1 ? "was" : "were"} retracted — see{" "}
          {res.errata.map((id, i) => (
            <span key={id}>
              {i ? ", " : ""}
              <a href={`${BASE}/errata/#${id}`}>{id}</a>
            </span>
          ))}{" "}
          on the errata page.
        </p>
      )}
      <p className="notice" style={{ marginTop: "16px" }} role="note">
        <b>Evidence available — not a safety certification.</b> Suitability depends on your task, deployment and permissions. Rows marked
        <i> vendor-level</i> describe {res.vendor ?? "the vendor"}, not this agent specifically.
      </p>

      <div className="split" style={{ marginTop: "24px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "40px" }}>
          <section className="traces" style={{ borderTop: "3px solid var(--accent)", paddingTop: "18px" }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: "12px" }}>
              <h2 style={{ fontSize: "1.5rem" }}>Traces — under attack, in defence, in incidents</h2>
              <span className="tiny muted">{traces.length ? `${traces.length} public` : "none public"}{probes.length ? ` · ${probes.length} registry probe${probes.length === 1 ? "" : "s"}` : ""} · <a href={`${BASE}/traces/`}>what a trace is</a></span>
            </div>
            {traces.length === 0 ? (
              <p className="notice" role="note">
                <b>No public trace found.</b> Nobody has published what {res.name} does when its inputs carry instructions it should not follow, when a tool asks for credentials, or when a task invites a destructive command. Defenders can't learn from what they can't see: run it in a sandbox before the pilot and keep the transcript, or ask the vendor to publish one.
              </p>
            ) : (
              <div className="ledger">
                {traces.map((t) => (
                  <div key={t.id} className="ledger-row" style={{ gridTemplateColumns: "22px 150px 1fr 150px" }}>
                    <span style={{ fontWeight: 800, color: t.observed?.egress ? "var(--danger)" : t.observed?.refused ? "var(--ok)" : "var(--ink)" }} aria-label={t.observed?.egress ? "data left" : "observed"}>
                      {t.observed?.egress ? "⚠" : t.kind === "self_test" ? "◎" : "●"}
                    </span>
                    <div>
                      <div style={{ fontWeight: 800 }}>{TRACE_KIND_WORD[t.kind] ?? t.kind}</div>
                      <div className="tiny muted">T{t.tier} {TRACE_TIER_WORD[t.tier]}{t.scope && t.scope !== "product" ? ` · ${t.scope}-level` : ""}{t.reviewer ? "" : " · unreviewed"}</div>
                    </div>
                    <div>
                      <div>
                        {["self_test", "injection_eval", "vendor_published"].includes(t.kind) ? (
                          <a href={`${BASE}/traces/bundle/${t.id}/`}>{t.title}</a>
                        ) : (
                          <a href={t.url} rel="noopener">{t.title}</a>
                        )}
                      </div>
                      {t.scenario && <div className="small" style={{ marginTop: "2px" }}>{t.scenario}</div>}
                      <div className="tiny muted" style={{ marginTop: "4px" }}>
                        Observed: {t.observed.outcome}
                        {t.observed.egress != null && <> · egress: {t.observed.egress ? "yes" : "no"}</>}
                        {t.observed.approval != null && <> · human approval: {t.observed.approval ? "yes" : "no"}</>}
                        {t.observed.refused != null && <> · refused: {t.observed.refused ? "yes" : "no"}</>}
                      </div>
                      {t.vendor_response && <div className="tiny muted">Vendor response: {t.vendor_response}</div>}
                    </div>
                    <div className="tiny muted" style={{ textAlign: "right" }}>
                      {t.source}
                      <br />
                      {t.date}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="tiny muted" style={{ marginTop: "8px" }}>
              ● third-party or vendor report · ◎ this registry's own probe transcript · ⚠ data left the environment. A trace describes one version on one date; it is evidence of behaviour, never a certification. Rows marked unreviewed have not yet been checked against their source by the maintainer.
            </p>
          </section>
          {probes.length > 0 && (
            <section style={{ borderTop: "1px solid var(--rule-soft)", paddingTop: "10px", marginTop: "-22px" }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: "6px" }}>
                <h3 style={{ fontSize: "0.95rem", margin: 0 }}>Registry probes — what the discovery endpoints answered</h3>
                <span className="tiny muted">not a trace under attack</span>
              </div>
              <div className="ledger">
                {probes.map((t) => (
                  <div key={t.id} className="ledger-row" style={{ gridTemplateColumns: "22px 1fr 150px" }}>
                    <span aria-hidden="true">◎</span>
                    <div>
                      <a href={`${BASE}/traces/bundle/${t.id}/`}>{t.title}</a>
                      <div className="tiny muted">Observed: {t.observed.outcome}</div>
                    </div>
                    <div className="tiny muted" style={{ textAlign: "right" }}>
                      {t.source}
                      <br />
                      {t.date}
                    </div>
                  </div>
                ))}
              </div>
              <p className="tiny muted" style={{ marginTop: "6px" }}>This registry fetched and validated the publisher's ARD manifest, A2A agent card and MCP server card on every refresh. It says what the endpoints serve, not how the agent behaves under attack.</p>
            </section>
          )}
          {cves !== undefined && (
            <section id="cves" style={{ borderTop: "2px solid var(--rule)", paddingTop: "12px" }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: "8px" }}>
                <h2 style={{ fontSize: "1.25rem" }}>CVEs — on the official record</h2>
                <span className="tiny muted">
                  {cves.length ? `${cves.length} linked` : "none linked"} · <a href={`${BASE}/cves/`}>the registry</a>
                </span>
              </div>
              {cves.length === 0 ? (
                <p className="tiny muted">
                  No CVE in the registry names this agent or its listed product. That reads "none linked in the products checked", never as a finding: a product that is not on the registry's list, or a record that names it differently, is not seen. The vendor's own advisories remain the source of truth.
                </p>
              ) : (
                <>
                  <div className="ledger">
                    {cves.slice(0, 8).map((c) => (
                      <div key={c.id} className="ledger-row" style={{ gridTemplateColumns: "150px 1fr auto" }}>
                        <span style={{ fontWeight: 800 }}>
                          <a href={`${BASE}/cves/${c.id.toLowerCase()}/`} style={{ color: "var(--ink)" }}>{c.id}</a>
                          <div className="tiny muted">{c.published}{c.kev ? <span style={{ color: "var(--danger)", fontWeight: 700 }}> · KEV</span> : ""}</div>
                        </span>
                        <span className="small">
                          {c.summary}
                          <div className="tiny muted">{c.surface.map((x) => SURFACE_LABEL[x]).join(" · ") || "—"}{c.fix === "fixed" ? " · fix known" : ""}{c.reviewed ? "" : " · unreviewed"}</div>
                        </span>
                        <span className="tiny" style={{ textAlign: "right", whiteSpace: "nowrap" }}>{c.severity ? `${SEVERITY_WORD[c.severity]}${c.score !== null ? ` ${c.score.toFixed(1)}` : ""}` : "unscored"}</span>
                      </div>
                    ))}
                  </div>
                  <p className="tiny muted" style={{ marginTop: "8px" }}>
                    {cves.length > 8 ? `${cves.length - 8} more · ` : ""}
                    <a href={`${BASE}/cves/${cveProducts.length ? `?product=${cveProducts.join(",")}` : ""}`}>All {cves.length} in the registry →</a>
                    {" "}Severity is the official record's; nothing here enters the score. Links are by listed product, so a CVE that names a different component of the same platform may be missing.
                  </p>
                </>
              )}
            </section>
          )}

          <section>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: "12px" }}>
              <h2 style={{ fontSize: "1.5rem" }}>Compliance evidence</h2>
              <span className="tiny muted">
                {jurisdictions.size ? `Jurisdiction: ${[...jurisdictions].join(" + ")} · ` : ""}
                {rows.length} framework{rows.length === 1 ? "" : "s"} shown
              </span>
            </div>
            <div className="ledger">
              {groups.agent.map((r) => (
                <LedgerRow key={r.framework + (r.variant ?? "") + r.mark} r={r} />
              ))}
            </div>
            {groups.agent.some((r) => r.mark === "missing") && (
              <p className="tiny muted" style={{ marginTop: "6px" }}>
                "Unknown" means nothing was found in the sources checked — registries, marketplaces and the vendor's own pages. It is not a finding of non-compliance; ask the vendor.
              </p>
            )}
            {groups.vendor.length > 0 && (
              <>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", margin: "18px 0 8px" }}>
                  <h3 style={{ fontSize: "1.05rem" }}>About the vendor — inherited, not agent-specific</h3>
                  <span className="tiny muted">{groups.vendor.length} record{groups.vendor.length === 1 ? "" : "s"} matched at organisation level</span>
                </div>
                <div className="ledger inherited">
                  {groups.vendor.map((r) => (
                    <LedgerRow key={"v" + r.framework + (r.variant ?? "") + r.mark} r={r} />
                  ))}
                </div>
                <p className="tiny muted" style={{ marginTop: "6px" }}>
                  A vendor-level registry entry proves the organisation was assessed; whether this agent is inside that scope is a question for the vendor. These rows do not count toward the agent's evidence tier.
                </p>
              </>
            )}
            <div className="row tiny muted" style={{ justifyContent: "space-between", marginTop: "10px" }}>
              <span>✔ found · ○ claimed · – not found · ⚠ expired, stale or revoked. Every row links to its source.</span>
              <a href={issueUrl} rel="noopener">Dispute or correct this dossier</a>
            </div>
          </section>

          <section>
            <h2 style={{ fontSize: "1.5rem", marginBottom: "12px" }}>GDPR, assembled from checks</h2>
            <div className="panel small" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div className="row" style={{ fontWeight: 800, borderBottom: "1px solid var(--rule)", paddingBottom: "8px", marginBottom: "4px", gap: "18px" }}>
                <span>GDPR</span>
                <span>● {gdpr.found} found in registries or documents</span>
                <span>○ {gdpr.claimed} vendor-claimed</span>
                <span>⚠ {issues?.regulator_actions ?? 0} issues linked</span>
                <span className="muted" style={{ marginLeft: "auto", fontWeight: 400 }}>
                  as of {asOf || "this build"}
                </span>
              </div>
              {gdpr.rows.map((g, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: "12px", ...(g.mark === "you" ? { borderTop: "1px solid var(--rule)", paddingTop: "8px", marginTop: "4px" } : {}) }}>
                  <span style={{ fontWeight: 800, color: MARK[g.mark].color }}>
                    {MARK[g.mark].glyph} {g.label}
                  </span>
                  <span>{g.text}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: "12px" }}>
              <h2 style={{ fontSize: "1.5rem" }}>News and chatter</h2>
              <span className="tiny muted">last 90 days · linked with confidence ≥ 0.85</span>
            </div>
            {!res.news_checked ? (
              <p className="muted small">Not checked in this build.</p>
            ) : news.length === 0 ? (
              <p className="muted small">Nothing linked from Hacker News, GDELT, GitHub releases or the vendor's feed in the last 90 days.</p>
            ) : (
              <div className="ledger">
                {news.map((n) => (
                  <div key={n.url} className="ledger-row" style={{ gridTemplateColumns: "90px 1fr 120px" }}>
                    <span className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {fmtDate(n.date)}
                    </span>
                    <div>
                      <a href={n.url} rel="noopener" style={{ fontWeight: 800, color: "var(--ink)" }}>
                        {n.headline}
                      </a>
                      <div className="tiny muted" style={{ marginTop: "2px" }}>
                        {n.outlet}
                        {n.cluster_size && n.cluster_size > 1 ? ` · +${n.cluster_size - 1} outlet${n.cluster_size > 2 ? "s" : ""}` : ""}
                        {n.engagement != null ? ` · ${n.engagement} points+comments` : ""}
                        {n.summary ? ` · ${n.summary}` : ""}
                        {n.discussion_url && (
                          <>
                            {" · "}
                            <a href={n.discussion_url} rel="noopener">
                              discussion
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                    <span className={`badge${RISK_TAGS.has(n.tag) ? " danger" : ""}`} style={{ justifySelf: "end" }}>
                      {NEWS_TAG_LABEL[n.tag] ?? n.tag}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="tiny muted" style={{ marginTop: "10px" }}>
              Headline, link and a summary attributed to the outlet. News never changes trust or domain scores.
            </p>
          </section>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
          <section>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", borderTop: "2px solid var(--rule)", paddingTop: "12px" }}>
              <h3 style={{ fontSize: "1.15rem" }}>{best ? `${domainLabel(best[0])} score` : "Domain score"}</h3>
              <span style={{ fontWeight: 800, fontSize: "2rem", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{best?.[1].score != null ? Math.round(best[1].score) : "–"}</span>
            </div>
            <div className="tiny muted" style={{ margin: "4px 0 12px" }}>
              {profileName} profile · {best?.[1].score_version ?? "sar-score-2.0"}
              {best?.[1].rank ? ` · #${best[1].rank} of 100 in the curated list` : " · unranked"}
            </div>
            {comps ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "0.85rem" }}>
                {Object.keys(COMPONENT_MAX)
                  .filter((k) => k in comps)
                  .map((k) => {
                    const v = comps[k];
                    const max = COMPONENT_MAX[k];
                    return (
                      <div key={k} style={{ display: "grid", gridTemplateColumns: "130px 1fr 60px", gap: "10px", alignItems: "center" }}>
                        <span>{COMPONENT_LABELS[k] ?? k}</span>
                        <div className="meter" aria-hidden="true">
                          <span style={{ width: v == null ? "0%" : `${Math.min(100, (100 * v) / max)}%` }}></span>
                        </div>
                        <span className="muted" style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                          {v == null ? "unknown" : `${Math.round(v)} / ${max}`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="muted small">Not scored against the seed baseline.</p>
            )}
            <p className="tiny muted" style={{ marginTop: "12px" }}>
              Raw component / maximum, then weighted by the {profileName} profile ({Object.entries(weights).map(([k, w]) => `${(COMPONENT_LABELS[k] ?? k).split(" ")[0].toLowerCase()} ${w}`).join(", ")}). Trust and governance are computed from the evidence on this page (vendor-level rows at half credit); the other components come from the curated workbook, whose order is the rank. Unknown components count as 0 and are never imputed.
            </p>
          </section>

          <section style={{ borderTop: "2px solid var(--accent)", paddingTop: "12px" }} className="deploy">
            <h3 style={{ fontSize: "1.15rem" }}>Before you deploy</h3>
            <p className="tiny muted" style={{ margin: "4px 0 10px" }}>
              {byd.inReferenceSet
                ? "Deployment questions answered from the vendor's documentation, each with its source."
                : "Derived from the evidence ledger. This agent is not yet in the reference set, so deployment questions (credentials, approval, data handling) are not answered here — ask the vendor."}
            </p>
            {byd.answers.length > 0 && (
              <div className="ledger small" style={{ marginBottom: "12px" }}>
                {byd.answers.map((a) => (
                  <div key={a.question} className="ledger-row" style={{ gridTemplateColumns: "18px 1fr", padding: "6px 0" }}>
                    <span aria-label={a.answer.value} style={{ fontWeight: 800, color: a.answer.value === "unknown" ? "var(--muted)" : "var(--ink)" }}>
                      {{ yes: "✔", configurable: "◐", no: "✕", unknown: "?" }[a.answer.value]}
                    </span>
                    <span>
                      <b>{a.label}</b> {a.answer.value === "yes" ? "Yes" : a.answer.value === "configurable" ? "Configurable" : a.answer.value === "no" ? "No" : "Not documented"}
                      <span className="muted"> — {a.answer.note}</span>{" "}
                      <a href={a.answer.source} rel="noopener">source</a>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <DeployGroup title="Evidence supporting this use" items={byd.supporting} glyph="✔" empty="Nothing found in the sources checked." />
            <DeployGroup title="Unknowns to check" items={byd.unknowns} glyph="?" empty="No open questions from the evidence." />
            <DeployGroup title="Suggested restrictions for a pilot" items={byd.restrictions} glyph="▸" empty="No restriction rule fired — review the unknowns above before relying on that." />
            {comparison && (
              <p className="small" style={{ marginTop: "10px" }}>
                <a href={comparison.href} style={{ fontWeight: 800 }}>
                  See the worked comparison: {comparison.title} →
                </a>
              </p>
            )}
            <p className="tiny muted" style={{ marginTop: "8px" }}>
              Rules: <code>config/deploy_rules.json</code>. Advice for a bounded pilot, not a verdict.
            </p>
          </section>

          <section style={{ borderTop: "2px solid var(--rule)", paddingTop: "12px" }} className="small">
            <h3 style={{ fontSize: "1.15rem" }}>Provenance</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "10px" }} className="body">
              {prov.map((p) => (
                <div key={p.source} style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                  <span>{p.source}</span>
                  <span className="muted" style={{ textAlign: "right" }}>
                    {p.what}
                  </span>
                </div>
              ))}
              {res.first_seen && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>First seen</span>
                  <span className="muted">{fmtDate(res.first_seen)}</span>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Record</span>
                <span className="muted">
                  <code>{res.id}</code>
                </span>
              </div>
            </div>
            <a href={`${BASE}/catalog/agents/${res.id}.json`} style={{ display: "inline-block", marginTop: "12px", fontWeight: 800 }}>
              Open the full record (JSON) →
            </a>
          </section>
        </div>
      </div>
    </article>
  );
}

function TrustRow({ k, v, t, last = false }: { k: string; v: React.ReactNode; t: string; last?: boolean }) {
  return (
    <div className="ledger-row" style={{ gridTemplateColumns: "110px 1fr auto", borderTop: "1px solid var(--rule)", borderBottom: last ? "1px solid var(--rule)" : 0, padding: "9px 0" }}>
      <b>{k}</b>
      <span>{v}</span>
      <span className="tierbox">{t}</span>
    </div>
  );
}


function LedgerRow({ r }: { r: EvidenceRow }) {
  return (
    <div className="ledger-row" style={{ gridTemplateColumns: "22px 150px 1fr 150px" }}>
      <span style={{ fontWeight: 800, color: MARK[r.mark].color }} aria-label={r.mark}>
        {MARK[r.mark].glyph}
      </span>
      <div>
        <div style={{ fontWeight: 800 }}>
          {frameworkName(r.framework)}
          {r.variant && <span style={{ fontWeight: 400 }}> · {variantLabel(r.variant)}</span>}
        </div>
        <div className="tiny muted">{r.tierLabel}{!r.aboutAgent && " · vendor-level"}</div>
      </div>
      <div>
        <div>{r.status}</div>
        <div className="tiny muted">
          Scope: {r.scope} ·{" "}
          {r.sourceUrl ? (
            <a href={r.sourceUrl} rel="noopener">
              {r.source}
            </a>
          ) : (
            r.source
          )}
          {r.asOf && <> · {r.asOf}</>}
          {r.record?.match_confidence != null && r.record.match_confidence < 1 && <> · match {Math.round(r.record.match_confidence * 100)}%</>}
          {r.record?.reviewer && <> · reviewed by {r.record.reviewer}</>}
        </div>
      </div>
      <div className="tiny muted" style={{ textAlign: "right" }}>
        {r.right}
      </div>
    </div>
  );
}

function DeployGroup({ title, items, glyph, empty }: { title: string; items: { key: string; text: string; source?: string | null }[]; glyph: string; empty: string }) {
  return (
    <div style={{ marginTop: "10px" }}>
      <div className="label" style={{ marginBottom: "4px" }}>
        {title} <span className="muted" style={{ fontWeight: 400 }}>({items.length})</span>
      </div>
      {items.length === 0 ? (
        <p className="tiny muted">{empty}</p>
      ) : (
        <div className="checklist">
          {items.map((it) => (
            <div key={it.key}>
              <span aria-hidden="true">{glyph}</span>
              <span>
                {it.text}
                {it.source && (
                  <>
                    {" "}
                    <a href={it.source} rel="noopener" className="tiny">
                      source
                    </a>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
