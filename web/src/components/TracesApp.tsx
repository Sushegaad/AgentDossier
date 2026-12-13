import { useCallback, useEffect, useMemo, useState } from "react";
import { BASE } from "../lib/data";
import { OWASP_AGENTIC } from "../lib/incident-filter";
import {
  CATEGORIES,
  CATEGORY_WORD,
  EMPTY_INCIDENT_FILTERS,
  INCIDENT_PRESETS,
  ROLE_ORDER,
  ROLE_WORD,
  TACTIC_NAME,
  TACTIC_ORDER,
  TACTIC_TILE,
  applyIncidentFilters,
  incidentFiltersFromParams,
  incidentFiltersToParams,
  incidentShape,
  type IncidentFilters,
  type IncidentRow,
} from "../lib/incident-filter";
import Drawer from "./registry/Drawer";
import Sparkline from "./registry/Sparkline";
import { copyText, cut, monthsBetween } from "./registry/common";

export interface TracesAppProps {
  rows: IncidentRow[];
  /** the last refresh's date: rows published on or after it carry the red dot */
  lastRefresh: string;
  syncUrl?: boolean;
}

type View = "table" | "matrix" | "timeline";
const PAGE = 25;

export default function TracesApp({ rows, lastRefresh, syncUrl = true }: TracesAppProps) {
  const [f, setF] = useState<IncidentFilters>(EMPTY_INCIDENT_FILTERS);
  const [view, setView] = useState<View>("table");
  const [limit, setLimit] = useState(PAGE);
  const [sel, setSel] = useState(-1);
  const [open, setOpen] = useState<IncidentRow | null>(null);

  useEffect(() => {
    if (syncUrl) setF(incidentFiltersFromParams(new URL(window.location.href).searchParams));
  }, [syncUrl]);
  useEffect(() => {
    if (!syncUrl) return;
    const p = incidentFiltersToParams(f).toString();
    const next = `${window.location.pathname}${p ? `?${p}` : ""}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }, [f, syncUrl]);
  useEffect(() => setLimit(PAGE), [f]);

  const visible = useMemo(() => applyIncidentFilters(rows, f, lastRefresh), [rows, f, lastRefresh]);
  const shape = useMemo(() => incidentShape(rows), [rows]);
  const months = useMemo(() => monthsBetween(shape.first, shape.last), [shape]);
  const monthCounts = useMemo(() => months.map((m) => rows.filter((r) => r.date.startsWith(m)).length), [months, rows]);
  const tmax = Math.max(1, ...Object.values(shape.tactics));
  const active = incidentFiltersToParams(f).toString().length > 0;

  const openRow = useCallback((r: IncidentRow | undefined) => {
    if (r) setOpen(r);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("tr-q")?.focus();
        return;
      }
      if (!visible.length) return;
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        setSel((s) => {
          const n = Math.max(0, Math.min(visible.length - 1, s + (e.key === "j" ? 1 : -1)));
          if (n >= limit) setLimit((l) => l + PAGE);
          window.setTimeout(() => document.querySelector(`[data-tr-i="${n}"]`)?.scrollIntoView({ block: "nearest" }), 0);
          return n;
        });
      } else if (e.key === "Enter" && sel >= 0) openRow(visible[sel]);
      else if (e.key === "c" && sel >= 0) copyText(visible[sel].id);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, sel, limit, openRow]);

  const activeTags: Array<[string, string]> = [];
  if (f.role) activeTags.push(["role", f.role]);
  if (f.category) activeTags.push(["category", CATEGORY_WORD[f.category]]);
  if (f.tactic) activeTags.push(["tactic", TACTIC_NAME[f.tactic]]);
  if (f.month) activeTags.push(["month", f.month]);
  if (f.preset) activeTags.push(["view", INCIDENT_PRESETS.find((p) => p.key === f.preset)?.label ?? f.preset]);
  if (f.q) activeTags.push(["search", f.q]);

  return (
    <div className="reg">
      <div className="reg-strip">
        <div className="reg-panel">
          <h3>
            Incidents by month{" "}
            <em>
              {rows.length} incidents, {shape.first} → {shape.last}
            </em>
          </h3>
          <Sparkline months={months} counts={monthCounts} active={f.month} onPick={(m) => setF({ ...f, month: f.month === m ? null : m })} label="Incidents per month; click a bar to filter" />
        </div>
        <div className="reg-panel">
          <h3>
            AI role{" "}
            <em>
              {shape.roles.attacker} attacker · {shape.roles.target} target{shape.roles.defender ? ` · ${shape.roles.defender} defender` : ""}
            </em>
          </h3>
          <div className="reg-segbar" role="group" aria-label="AI role">
            {ROLE_ORDER.map((x) =>
              shape.roles[x] ? (
                <button key={x} type="button" style={{ flex: shape.roles[x], background: `var(--role-${x})`, color: x === "target" ? "var(--bg)" : "#fff" }} aria-pressed={f.role === x} onClick={() => setF({ ...f, role: f.role === x ? null : x })} title={`${ROLE_WORD[x]}: ${shape.roles[x]}`}>
                  {shape.roles[x]}
                </button>
              ) : null,
            )}
          </div>
          <div className="reg-legend">
            {ROLE_ORDER.map((x) => (
              <span key={x}>
                <i style={{ background: `var(--role-${x})` }} />
                {ROLE_WORD[x]}
              </span>
            ))}
          </div>
          <h3 style={{ marginTop: 14 }}>Category</h3>
          <div className="reg-chips" style={{ marginTop: 6 }}>
            {CATEGORIES.filter((c) => shape.categories[c]).map((c) => (
              <button key={c} type="button" className="reg-chip" aria-pressed={f.category === c} onClick={() => setF({ ...f, category: f.category === c ? null : c })}>
                {CATEGORY_WORD[c]} <span className="muted">{shape.categories[c]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="reg-panel">
          <h3>
            ATT&amp;CK tactics across incidents <em>14 tactics</em>
          </h3>
          <div className="reg-tiles" role="group" aria-label="Tactics">
            {TACTIC_ORDER.map(([id, name, tile]) => {
              const n = shape.tactics[id];
              const share = n / tmax;
              return (
                <button
                  key={id}
                  type="button"
                  className="reg-tile"
                  aria-pressed={f.tactic === id}
                  title={`${name} (${id}): ${n} incident${n === 1 ? "" : "s"}`}
                  aria-label={`${name}: ${n}`}
                  // shade steps from 0 to 60% of the accent with ink text, then 70–85% with white text: both sides pass AA
                  style={{ background: `color-mix(in srgb, var(--accent-ink) ${Math.round(share > 0.7 ? 70 + (share - 0.7) * 50 : share * 85)}%, var(--bg-2))`, color: share > 0.7 ? "#fff" : "var(--ink)" }}
                  onClick={() => setF({ ...f, tactic: f.tactic === id ? null : id })}
                >
                  {tile}
                  <span className="n">{n}</span>
                </button>
              );
            })}
          </div>
          <div className="tiny muted" style={{ marginTop: 6 }}>
            Shade = how many incidents involve the tactic (the reviewer's reading of the sources). Hover for the name.
          </div>
        </div>
      </div>

      <div className="reg-ctl">
        <div className="reg-search">
          <label className="sr-only" htmlFor="tr-q">
            Search incidents
          </label>
          <input id="tr-q" type="search" value={f.q} placeholder="Search incidents: title, attacker, defender, agent named, CVE id" onChange={(e) => setF({ ...f, q: e.target.value })} autoComplete="off" />
          <kbd>/</kbd>
        </div>
        <div className="reg-chips">
          {INCIDENT_PRESETS.map((p) => (
            <button key={p.key} type="button" className="reg-chip" aria-pressed={f.preset === p.key} onClick={() => setF({ ...f, preset: f.preset === p.key ? null : p.key })}>
              {p.label}
            </button>
          ))}
        </div>
        <span className="seg" role="group" aria-label="View" style={{ marginLeft: "auto", fontSize: ".8rem" }}>
          {(["table", "matrix", "timeline"] as View[]).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} style={{ padding: "4px 10px" }}>
              {v === "table" ? "Table" : v === "matrix" ? "Tactic matrix" : "Timeline"}
            </button>
          ))}
        </span>
      </div>
      <div className="reg-active" aria-live="polite">
        <b className="tn">{visible.length}</b>&nbsp;of {rows.length}
        {activeTags.map(([k, v]) => (
          <span key={k} className="f">
            {k}
            <b>{v}</b>
          </span>
        ))}
        {active && (
          <button type="button" className="reg-chip" onClick={() => setF(EMPTY_INCIDENT_FILTERS)}>
            clear
          </button>
        )}
      </div>

      {view === "table" && (
        <>
          <div className="reg-thead reg-tgrid">
            <span>ID · date</span>
            <span>Incident</span>
            <span>Tactics</span>
            <span>Sources</span>
            <span />
          </div>
          <div className="reg-ledger">
            {visible.length === 0 && <div className="reg-empty">No incident matches these filters.</div>}
            {visible.slice(0, limit).map((r, i) => (
              <div
                key={r.id}
                className="reg-row reg-tgrid"
                data-tr-i={i}
                data-selected={i === sel}
                style={{ borderLeftColor: `var(--role-${r.ai_role})` }}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a,button")) return;
                  setSel(i);
                  openRow(r);
                }}
              >
                <div className="reg-id">
                  {r.id}
                  {r.date >= lastRefresh && <span className="reg-new" title="published in the last refresh" />}
                  <small className="tn">{r.date}</small>
                  <small>{r.category === "red_team" ? "red team" : r.category === "incident" ? "incident" : r.category}</small>
                </div>
                <div>
                  <button
                    type="button"
                    className="reg-ttl reg-open"
                    onClick={() => {
                      setSel(i);
                      openRow(r);
                    }}
                  >
                    {r.title}
                  </button>
                  <div className="reg-sub">
                    <span title="attacker, as described">{cut(r.attacker, 72)}</span>
                    <span className="arr" aria-label="against">
                      →
                    </span>
                    <span title="defender, as described">{cut(r.defender, 72)}</span>
                  </div>
                </div>
                <div className="reg-tags">
                  {r.tactics.map((t) => (
                    <span key={t} className="reg-tt" title={TACTIC_NAME[t] ?? t}>
                      {TACTIC_TILE[t] ?? t}
                    </span>
                  ))}
                  {!r.tactics.length && <span className="tiny muted">—</span>}
                </div>
                <div className="small tn">
                  {r.sources.length}
                  <div className="tiny muted">{r.machine ? "machine-reviewed" : "hand-curated"}</div>
                  {r.attention && (
                    <div className="tiny" style={{ color: "var(--danger)" }} title="a source link moved or no longer answers">
                      ⚠ source link
                    </div>
                  )}
                </div>
                <div className="reg-tools">
                  <button type="button" onClick={(e) => copyText(r.id, e.currentTarget)}>
                    copy id
                  </button>
                  <a href={`${BASE}/traces/${r.id.toLowerCase()}/`}>page →</a>
                </div>
              </div>
            ))}
          </div>
          {visible.length > limit && (
            <div className="row" style={{ margin: "14px 0", gap: 12, alignItems: "center" }}>
              <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>
                Show {Math.min(PAGE, visible.length - limit)} more
              </button>
              <span className="tiny muted">
                {limit} of {visible.length}
              </span>
            </div>
          )}
        </>
      )}

      {view === "matrix" && (
        <div className="reg-matrix">
          <table>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>ID</th>
                <th style={{ textAlign: "left" }}>Incident</th>
                {TACTIC_ORDER.map(([id, name, tile]) => (
                  <th key={id} title={name} scope="col">
                    <abbr title={name} style={{ textDecoration: "none" }}>
                      {tile}
                    </abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} onClick={() => openRow(r)} style={{ cursor: "pointer" }}>
                  <td>{r.id}</td>
                  <td title={r.title}>{r.title}</td>
                  {TACTIC_ORDER.map(([id, name]) => (
                    <td key={id}>{r.tactics.includes(id) ? <span className="reg-dot" style={{ background: `var(--role-${r.ai_role})` }} title={name} /> : ""}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="tiny muted" style={{ marginTop: 8 }}>
            One dot per tactic the sources describe, coloured by the agent's role (red attacker, ink target, green defender) — a small ATT&amp;CK Navigator for agent incidents. Tactics are the reviewer's reading of the reports.
          </p>
        </div>
      )}

      {view === "timeline" && <Timeline rows={visible} months={months} onOpen={openRow} />}

      <p className="reg-keys">
        <kbd>/</kbd> search · <kbd>j</kbd> <kbd>k</kbd> move · <kbd>enter</kbd> open · <kbd>esc</kbd> close · <kbd>c</kbd> copy id
      </p>

      <Drawer open={!!open} onClose={() => setOpen(null)} label="Incident detail">
        {open && <IncidentDetail r={open} />}
      </Drawer>
    </div>
  );
}

function Timeline({ rows, months, onOpen }: { rows: IncidentRow[]; months: string[]; onOpen: (r: IncidentRow) => void }) {
  const W = 1200;
  const pad = 40;
  const bw = (W - pad * 2) / Math.max(1, months.length);
  const lanes: Record<string, number> = { attacker: 40, target: 85, defender: 130 };
  const stack: Record<string, number> = {};
  return (
    <div className="reg-tl">
      <svg viewBox={`0 0 ${W} 180`} role="img" aria-label="Incidents on a timeline by date and AI role">
        <line x1={pad} x2={W - pad} y1={160} y2={160} stroke="var(--rule)" strokeWidth={2} />
        {months.map((m, i) => {
          const x = pad + i * bw;
          return (
            <g key={m}>
              <line x1={x} x2={x} y1={155} y2={165} stroke="var(--rule)" />
              {(m.endsWith("-01") || m.endsWith("-07")) && (
                <text x={x + 2} y={176} fontSize={10} fill="var(--muted)">
                  {m}
                </text>
              )}
            </g>
          );
        })}
        {Object.entries(lanes).map(([k, y]) => (
          <text key={k} x={0} y={y + 4} fontSize={10} fontWeight={800} fill={`var(--role-${k})`}>
            {k}
          </text>
        ))}
        {rows.map((r) => {
          const mi = months.indexOf(r.date.slice(0, 7));
          if (mi < 0) return null;
          const day = Number(r.date.slice(8, 10)) || 15;
          const x = pad + mi * bw + (day / 31) * bw;
          const key = `${r.ai_role}-${mi}`;
          stack[key] = (stack[key] ?? 0) + 1;
          const y = (lanes[r.ai_role] ?? 85) - (stack[key] - 1) * 7;
          return (
            <g key={r.id} className="reg-m" onClick={() => onOpen(r)} role="button" tabIndex={0} aria-label={`${r.id} ${r.title}`} onKeyDown={(e) => e.key === "Enter" && onOpen(r)}>
              <title>{`${r.id} ${r.title} (${r.date})`}</title>
              <rect x={x - 5} y={y - 5} width={10} height={10} fill={`var(--role-${r.ai_role})`} />
            </g>
          );
        })}
      </svg>
      <p className="tiny muted">One mark per incident by date and the agent's role; hover for the title, click to open. Gaps are the record's, not the registry's.</p>
    </div>
  );
}

function IncidentDetail({ r }: { r: IncidentRow }) {
  return (
    <div>
      <div className="eyebrow" style={{ color: `var(--role-${r.ai_role})` }}>
        {r.id} · {ROLE_WORD[r.ai_role]} · {CATEGORY_WORD[r.category].toLowerCase()}
      </div>
      <h2 style={{ fontSize: "1.25rem", lineHeight: 1.2, margin: "6px 0 10px" }}>{r.title}</h2>
      <div className="tiny muted">Kill chain · tactics the sources describe, in ATT&amp;CK order</div>
      <div className="reg-kc" aria-hidden="true">
        {TACTIC_ORDER.map(([id, name]) => (
          <div key={id} data-on={r.tactics.includes(id)} title={name} />
        ))}
      </div>
      <p className="small" style={{ margin: "0 0 10px" }}>
        {r.tactics.map((t) => TACTIC_NAME[t] ?? t).join(" · ") || "—"}
      </p>
      <p style={{ color: "var(--body)" }}>{r.summary}</p>
      <dl className="reg-dl">
        <dt>When</dt>
        <dd className="tn">
          {r.date}
          {r.window ? ` · ${r.window}` : ""}
        </dd>
        <dt>Attacker</dt>
        <dd>{r.attacker}</dd>
        <dt>Defender</dt>
        <dd>{r.defender}</dd>
        {r.scale && (
          <>
            <dt>Scale</dt>
            <dd>{r.scale}</dd>
          </>
        )}
        {r.impact && (
          <>
            <dt>Impact</dt>
            <dd>{r.impact}</dd>
          </>
        )}
        {r.models_named.length > 0 && (
          <>
            <dt>Models named</dt>
            <dd>
              {r.models_named.map((m, i) => (
                <span key={`${m.name}${i}`}>
                  {i ? ", " : ""}
                  {m.name} <span className="muted">({m.role})</span>
                </span>
              ))}
            </dd>
          </>
        )}
        {r.owasp_agentic.length > 0 && (
          <>
            <dt>OWASP Agentic</dt>
            <dd>{r.owasp_agentic.map((id) => `${id} ${OWASP_AGENTIC[id] ?? ""}`.trim()).join("; ")}</dd>
          </>
        )}
        {r.atlas.length > 0 && (
          <>
            <dt>MITRE ATLAS</dt>
            <dd className="mono">{r.atlas.join(", ")}</dd>
          </>
        )}
        {r.cves.length > 0 && (
          <>
            <dt>CVEs on record</dt>
            <dd>
              {r.cves.map((c, i) => (
                <span key={c}>
                  {i ? ", " : ""}
                  <a href={`${BASE}/cves/${c.toLowerCase()}/`} className="mono">
                    {c}
                  </a>
                </span>
              ))}
            </dd>
          </>
        )}
      </dl>
      {r.lessons.length > 0 && (
        <>
          <div className="tiny muted">What defenders can take</div>
          <ul className="reg-quote">
            {r.lessons.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </>
      )}
      <div className="tiny muted">Sources · {r.sources.length}</div>
      <ul className="reg-srcs">
        {r.sources.map((s) => (
          <li key={s.url}>
            <a href={s.url} rel="noopener">
              {s.title}
            </a>
            {s.outlet ? <span className="muted"> — {s.outlet}</span> : null}
          </li>
        ))}
      </ul>
      <div className="row" style={{ gap: 10, flexWrap: "wrap", margin: "14px 0" }}>
        <a className="btn primary" href={`${BASE}/traces/${r.id.toLowerCase()}/`}>
          Full record →
        </a>
        <button type="button" className="btn" onClick={(e) => copyText(r.id, e.currentTarget)}>
          Copy id
        </button>
        <a className="btn" href={`${BASE}/traces/${r.id.toLowerCase()}/stix.json`}>
          STIX 2.1
        </a>
      </div>
      <p className="reg-note">
        {r.machine ? "Published by the weekly machine review from the sources above; every field is as the sources state it, or empty." : "Hand-curated from the sources above."} As reported — not an attribution, a finding of fault or a legal conclusion.
      </p>
    </div>
  );
}
