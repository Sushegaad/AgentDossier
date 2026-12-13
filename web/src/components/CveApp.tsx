import { useCallback, useEffect, useMemo, useState } from "react";
import { BASE } from "../lib/data";
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  CVE_PRESETS,
  DEFAULT_FILTERS,
  EMPTY_FILTERS,
  SEVERITY_ORDER,
  SEVERITY_WORD,
  SURFACE_LABEL,
  SURFACE_ORDER,
  applyFilters,
  cveShape,
  cveSlug,
  filtersFromParams,
  filtersToParams,
  rowsToCsv,
  type CveFilters,
  type CveRow,
  type CveSurface,
  type Severity,
  type SortKey,
} from "../lib/cve-filter";
import Drawer from "./registry/Drawer";
import Sparkline from "./registry/Sparkline";
import { copyText, mark } from "./registry/common";

export interface CveAppProps {
  /** Rows, when the page inlines them; otherwise fetched from <base>/cves/list.json. */
  rows?: CveRow[];
  /** Listed-product id → display name (config/cve_products.json). */
  productNames: Record<string, string>;
  /** The registry's build date: rows published on or after the previous refresh carry the red dot. */
  lastRefresh?: string;
  syncUrl?: boolean;
  pageSize?: number;
}

type View = "table" | "products" | "timeline";
const SEV4 = SEVERITY_ORDER.filter((s) => s !== "NONE");
const SEVC: Record<string, string> = { CRITICAL: "var(--sev-critical)", HIGH: "var(--sev-high)", MEDIUM: "var(--sev-medium)", LOW: "var(--sev-low)" };
const SORTS: { key: SortKey; label: string }[] = [
  { key: "published", label: "Newest" },
  { key: "modified", label: "Modified" },
  { key: "score", label: "Score" },
  { key: "id", label: "ID" },
];

export default function CveApp(props: CveAppProps) {
  const [rows, setRows] = useState<CveRow[] | null | undefined>(props.rows);
  const [f, setF] = useState<CveFilters>(DEFAULT_FILTERS);
  const [view, setView] = useState<View>("table");
  const [limit, setLimit] = useState(props.pageSize ?? 40);
  const [sel, setSel] = useState(-1);
  const [open, setOpen] = useState<CveRow | null>(null);
  const syncUrl = props.syncUrl ?? true;
  const pageSize = props.pageSize ?? 40;
  const since = props.lastRefresh ?? "9999-12-31";

  useEffect(() => {
    if (syncUrl) setF(filtersFromParams(new URL(window.location.href).searchParams));
    if (props.rows !== undefined) return;
    fetch(`${BASE}/cves/list.json`)
      .then((r) => (r.ok ? (r.json() as Promise<CveRow[]>) : null))
      .then(setRows)
      .catch(() => setRows(null));
  }, [props.rows, syncUrl]);

  useEffect(() => {
    if (!syncUrl || rows === undefined) return;
    const p = filtersToParams(f).toString();
    const isDefault = p === filtersToParams(DEFAULT_FILTERS).toString();
    const next = isDefault ? window.location.pathname : `${window.location.pathname}${p ? `?${p}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
  }, [f, rows, syncUrl]);
  useEffect(() => setLimit(pageSize), [f, pageSize]);

  const visible = useMemo(() => (rows ? applyFilters(rows, f, since) : []), [rows, f, since]);
  const shape = useMemo(() => (rows ? cveShape(rows) : null), [rows]);
  const differsFromAll = filtersToParams({ ...f, sort: "published" }).toString() !== filtersToParams({ ...EMPTY_FILTERS, sort: "published" }).toString();
  const openRow = useCallback((r: CveRow | undefined) => {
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
        document.getElementById("cve-q")?.focus();
        return;
      }
      if (!visible.length) return;
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        setSel((s) => {
          const n = Math.max(0, Math.min(visible.length - 1, s + (e.key === "j" ? 1 : -1)));
          if (n >= limit) setLimit((l) => l + pageSize);
          window.setTimeout(() => document.querySelector(`[data-cv-i="${n}"]`)?.scrollIntoView({ block: "nearest" }), 0);
          return n;
        });
      } else if (e.key === "Enter" && sel >= 0) openRow(visible[sel]);
      else if (e.key === "c" && sel >= 0) copyText(visible[sel].id);
      else if (e.key === "o" && sel >= 0) window.open(`https://nvd.nist.gov/vuln/detail/${visible[sel].id}`, "_blank", "noopener");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, sel, limit, pageSize, openRow]);

  if (rows === undefined) return <p className="muted">Loading the registry…</p>;
  if (rows === null || !shape)
    return (
      <div className="notice warn">
        The CVE list could not be loaded. The registry is also published as <a href={`${BASE}/cves/export.json`}>export.json</a>.
      </div>
    );

  const gmax = Math.max(1, ...shape.grid.flat());
  const sevOne = f.severity.length === 1 ? f.severity[0] : null;
  const cell = f.surface.length === 1 && sevOne ? [f.surface[0], sevOne] : null;
  const setSeverity = (s: Severity) => setF({ ...f, severity: sevOne === s && !f.surface.length ? [] : [s], surface: cell ? [] : f.surface });
  const setCell = (s: CveSurface, v: Severity) => setF({ ...f, surface: cell && cell[0] === s && cell[1] === v ? [] : [s], severity: cell && cell[0] === s && cell[1] === v ? [] : [v] });
  const tags: Array<[string, string]> = [];
  if (f.severity.length) tags.push(["severity", f.severity.map((s) => SEVERITY_WORD[s]).join(", ")]);
  if (f.surface.length) tags.push(["surface", f.surface.map((s) => SURFACE_LABEL[s]).join(", ")]);
  if (f.category.length) tags.push(["category", f.category.map((c) => CATEGORY_LABEL[c]).join(", ")]);
  if (f.product.length) tags.push(["product", f.product.map((p) => props.productNames[p] ?? p).join(", ")]);
  if (f.month) tags.push(["month", f.month]);
  if (f.year) tags.push(["year", f.year]);
  if (f.kev) tags.push(["flag", "in KEV"]);
  if (f.fix) tags.push(["fix", f.fix]);
  if (f.preset) tags.push(["view", CVE_PRESETS.find((p) => p.key === f.preset)?.label ?? f.preset]);
  if (f.q) tags.push(["search", f.q]);

  return (
    <div className="reg">
      <div className="reg-strip">
        <div className="reg-panel">
          <h3>
            Published per month{" "}
            <em>
              {(rows.length - shape.earlier).toLocaleString()} since {shape.months[0]?.slice(0, 4)} · {shape.earlier} earlier
            </em>
          </h3>
          <Sparkline months={shape.months} counts={shape.perMonth} marks={shape.kevMonth} active={f.month} onPick={(m) => setF({ ...f, month: f.month === m ? null : m })} label="CVEs published per month; click a bar to filter" />
          <div className="tiny muted">Red caps: a CVE from that month is in CISA KEV.</div>
        </div>
        <div className="reg-panel">
          <h3>
            Severity (official CVSS){" "}
            <em>
              {shape.severity.CRITICAL} critical of {rows.length.toLocaleString()}
            </em>
          </h3>
          <div className="reg-segbar" role="group" aria-label="Severity">
            {SEV4.map((s) => (
              <button key={s} type="button" style={{ flex: shape.severity[s], background: SEVC[s], color: s === "CRITICAL" ? "#fff" : "var(--ink)" }} aria-pressed={sevOne === s && !cell} onClick={() => setSeverity(s)} title={`${SEVERITY_WORD[s]}: ${shape.severity[s]}`}>
                {shape.severity[s]}
              </button>
            ))}
          </div>
          <div className="reg-legend">
            {SEV4.map((s) => (
              <span key={s}>
                <i style={{ background: SEVC[s] }} />
                {SEVERITY_WORD[s].toLowerCase()}
              </span>
            ))}
          </div>
          <h3 style={{ marginTop: 14 }}>Category</h3>
          <div className="reg-chips" style={{ marginTop: 6 }}>
            {CATEGORY_ORDER.map((c) => (
              <button key={c} type="button" className="reg-chip" aria-pressed={f.category.includes(c)} onClick={() => setF({ ...f, category: f.category.includes(c) ? [] : [c] })}>
                {CATEGORY_LABEL[c]} <span className="muted">{shape.category[c]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="reg-panel">
          <h3>
            Attack surface × severity <em>click a cell</em>
          </h3>
          <svg viewBox="0 0 400 230" role="group" aria-label="Attack surface by severity; each cell filters the table">
            {SEV4.map((v, j) => (
              <text key={v} x={118 + j * 58 + 29} y={10} fontSize={9} fontWeight={800} textAnchor="middle" fill="var(--muted)">
                {SEVERITY_WORD[v].toUpperCase()}
              </text>
            ))}
            {SURFACE_ORDER.map((s, i) => {
              const y = 16 + i * 19;
              return (
                <g key={s}>
                  <text x={112} y={y + 12} fontSize={9.5} textAnchor="end" fill="var(--ink)">
                    {SURFACE_LABEL[s]}
                  </text>
                  {SEV4.map((v, j) => {
                    const n = shape.grid[i][j];
                    const on = !!cell && cell[0] === s && cell[1] === v;
                    return (
                      <g key={v} className="reg-cell" role="button" tabIndex={0} aria-pressed={on} aria-label={`${SURFACE_LABEL[s]}, ${SEVERITY_WORD[v]}: ${n}`} onClick={() => setCell(s, v)} onKeyDown={(e) => e.key === "Enter" && setCell(s, v)}>
                        <title>{`${SURFACE_LABEL[s]} × ${SEVERITY_WORD[v]}: ${n}`}</title>
                        <rect x={118 + j * 58} y={y} width={56} height={17} fill={SEVC[v]} fillOpacity={0.12 + 0.88 * Math.sqrt(n / gmax)} stroke="var(--bg)" />
                        <text x={118 + j * 58 + 28} y={y + 12} fontSize={9} textAnchor="middle" fontWeight={700} fill={v === "CRITICAL" && n / gmax > 0.3 ? "#fff" : "var(--ink)"}>
                          {n}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="reg-ctl">
        <div className="reg-search">
          <label className="sr-only" htmlFor="cve-q">
            Search CVEs
          </label>
          <input id="cve-q" type="search" value={f.q} placeholder="Search: CVE id, product, CWE, words in the description" onChange={(e) => setF({ ...f, q: e.target.value })} autoComplete="off" />
          <kbd>/</kbd>
        </div>
        <div className="reg-chips">
          {CVE_PRESETS.map((p) => (
            <button key={p.key} type="button" className="reg-chip" aria-pressed={f.preset === p.key} onClick={() => setF({ ...f, preset: f.preset === p.key ? null : p.key, severity: f.preset === p.key ? f.severity : [] })}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="reg-ctl" style={{ marginTop: 0 }}>
        <span className="seg" role="group" aria-label="View" style={{ fontSize: ".8rem" }}>
          {(["table", "products", "timeline"] as View[]).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} style={{ padding: "4px 10px" }}>
              {v === "table" ? "Table" : v === "products" ? "By product" : "Timeline"}
            </button>
          ))}
        </span>
        <span className="seg" role="group" aria-label="Sort" style={{ fontSize: ".8rem" }}>
          {SORTS.map((s) => (
            <button key={s.key} type="button" aria-pressed={f.sort === s.key} onClick={() => setF({ ...f, sort: s.key })} style={{ padding: "4px 10px" }}>
              {s.label}
            </button>
          ))}
        </span>
        <span className="reg-chips">
          <button type="button" className="reg-chip" aria-pressed={f.kev} onClick={() => setF({ ...f, kev: !f.kev })}>
            KEV only
          </button>
          <button type="button" className="reg-chip" aria-pressed={f.fix === "fixed"} onClick={() => setF({ ...f, fix: f.fix === "fixed" ? null : "fixed" })}>
            Fix known
          </button>
        </span>
        <span className="row" style={{ marginLeft: "auto", gap: 10 }}>
          <button type="button" className="btn link small" onClick={(e) => copyText(rowsToCsv(visible), e.currentTarget)}>
            Copy CSV ({visible.length.toLocaleString()})
          </button>
          <a className="btn link small" href={`${BASE}/cves/export.json`}>
            Full registry (JSON)
          </a>
        </span>
      </div>
      <div className="reg-active" aria-live="polite">
        <b className="tn">{visible.length.toLocaleString()}</b>&nbsp;of {rows.length.toLocaleString()}
        {tags.map(([k, v]) => (
          <span key={k} className="f">
            {k}
            <b>{v}</b>
          </span>
        ))}
        {differsFromAll && (
          <button type="button" className="reg-chip" onClick={() => setF({ ...EMPTY_FILTERS, sort: f.sort })}>
            show all
          </button>
        )}
        {!differsFromAll && (
          <button type="button" className="reg-chip" onClick={() => setF({ ...DEFAULT_FILTERS, sort: f.sort })}>
            critical only
          </button>
        )}
      </div>

      {view === "table" && (
        <>
          <div className="reg-thead reg-cgrid">
            <span>CVE · published</span>
            <span>What it is</span>
            <span>Products</span>
            <span>Surface</span>
            <span>Severity</span>
            <span />
          </div>
          <div className="reg-ledger">
            {visible.length === 0 && <div className="reg-empty">No CVE matches these filters.</div>}
            {visible.slice(0, limit).map((r, i) => (
              <div
                key={r.id}
                className="reg-row reg-cgrid"
                data-cv-i={i}
                data-selected={i === sel}
                style={{ borderLeftColor: (r.severity && SEVC[r.severity]) || "var(--rule-soft)" }}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a,button")) return;
                  setSel(i);
                  openRow(r);
                }}
              >
                <div className="reg-id">
                  {r.id}
                  {r.published >= since && <span className="reg-new" title="published since the last refresh" />}
                  <small className="tn">{r.published}</small>
                  {r.kev && (
                    <small>
                      <span className="reg-kev">KEV</span>
                    </small>
                  )}
                </div>
                <div>
                  <button
                    type="button"
                    className="reg-ttl reg-open"
                    style={{ fontWeight: 500, fontSize: ".9rem" }}
                    onClick={() => {
                      setSel(i);
                      openRow(r);
                    }}
                  >
                    {r.summary}
                  </button>
                  <div className="reg-tags">
                    {r.cwe.slice(0, 3).map((c) => (
                      <a key={c} className="reg-tt" href={`https://cwe.mitre.org/data/definitions/${c.replace("CWE-", "")}.html`} rel="noopener" title={`${c} on MITRE`}>
                        {c}
                      </a>
                    ))}
                    <span className="reg-tt word" style={{ background: "transparent" }}>
                      {CATEGORY_LABEL[r.category]}
                    </span>
                  </div>
                </div>
                <div>
                  {r.products.length ? (
                    <>
                      {r.products.slice(0, 2).map((p) => (
                        <span key={p} className="reg-pchip">
                          <i>{mark(p)}</i>
                          {p.length > 22 ? `${p.slice(0, 21)}…` : p}
                        </span>
                      ))}
                      {r.products.length > 2 && <span className="tiny muted">+{r.products.length - 2}</span>}
                    </>
                  ) : (
                    <span className="tiny muted">no CPE product</span>
                  )}
                </div>
                <div className="reg-tags">
                  {r.surface.length ? r.surface.map((s) => <span key={s} className="reg-tt word">{SURFACE_LABEL[s]}</span>) : <span className="tiny muted">—</span>}
                </div>
                <div>
                  {r.severity && SEVC[r.severity] ? (
                    <span className="reg-sev" style={{ background: SEVC[r.severity], color: r.severity === "CRITICAL" ? "#fff" : "var(--ink)" }}>
                      {SEVERITY_WORD[r.severity]} {r.score !== null ? r.score.toFixed(1) : ""}
                    </span>
                  ) : (
                    <span className="tiny muted">unscored</span>
                  )}
                  {r.fix === "fixed" && <div className="reg-fix">✓ fix known</div>}
                  {(r.agents > 0 || r.incidents > 0) && (
                    <div className="tiny muted">
                      {r.agents > 0 ? `${r.agents} dossier${r.agents > 1 ? "s" : ""}` : ""}
                      {r.agents > 0 && r.incidents > 0 ? " · " : ""}
                      {r.incidents > 0 ? `${r.incidents} trace${r.incidents > 1 ? "s" : ""}` : ""}
                    </div>
                  )}
                </div>
                <div className="reg-tools">
                  <button type="button" onClick={(e) => copyText(r.id, e.currentTarget)}>
                    copy
                  </button>
                  <a href={`https://nvd.nist.gov/vuln/detail/${r.id}`} rel="noopener">
                    NVD ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
          {visible.length > limit && (
            <div className="row" style={{ margin: "14px 0", gap: 12, alignItems: "center" }}>
              <button type="button" className="btn" onClick={() => setLimit(limit + pageSize)}>
                Show {Math.min(pageSize, visible.length - limit)} more
              </button>
              <span className="tiny muted">
                {limit} of {visible.length.toLocaleString()}
              </span>
            </div>
          )}
        </>
      )}

      {view === "products" && (
        <ByProduct
          rows={visible}
          onPick={(label) => {
            const id = Object.entries(props.productNames).find(([, n]) => n === label)?.[0];
            setF({ ...f, product: id ? [id] : f.product, q: id ? f.q : label });
            setView("table");
          }}
        />
      )}
      {view === "timeline" && <CveTimeline rows={visible} months={shape.months} onOpen={openRow} />}

      <p className="reg-keys">
        <kbd>/</kbd> search · <kbd>j</kbd> <kbd>k</kbd> move · <kbd>enter</kbd> open · <kbd>esc</kbd> close · <kbd>c</kbd> copy id · <kbd>o</kbd> open NVD
      </p>

      <Drawer open={!!open} onClose={() => setOpen(null)} label="CVE detail">
        {open && <CveDetail r={open} />}
      </Drawer>
    </div>
  );
}

function ByProduct({ rows, onPick }: { rows: CveRow[]; onPick: (label: string) => void }) {
  const by: Record<string, Record<string, number>> = {};
  for (const r of rows)
    for (const p of r.products) {
      const b = (by[p] ??= { n: 0, CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 });
      b.n += 1;
      if (r.severity && r.severity in b) b[r.severity] += 1;
    }
  const list = Object.entries(by)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 40);
  const max = list[0]?.[1].n ?? 1;
  return (
    <div className="reg-byprod">
      <p className="tiny muted" style={{ margin: "4px 0 8px" }}>
        Products with the most CVEs in the current selection, severity mix as the official record rates them. Click a bar to filter the table to that product.
      </p>
      {list.length === 0 && <div className="reg-empty">No product in the current selection.</div>}
      {list.map(([p, v]) => (
        <button key={p} type="button" className="reg-bp" onClick={() => onPick(p)}>
          <span>
            <span className="reg-pchip" style={{ margin: 0 }}>
              <i>{mark(p)}</i>
              {p}
            </span>
          </span>
          <span className="b" style={{ width: `${(v.n / max) * 100}%` }}>
            {SEV4.map((s) => (v[s] ? <i key={s} style={{ flex: v[s], background: SEVC[s] }} title={`${SEVERITY_WORD[s]} ${v[s]}`} /> : null))}
          </span>
          <span className="tn small" style={{ textAlign: "right" }}>
            {v.n}
          </span>
        </button>
      ))}
    </div>
  );
}

function CveTimeline({ rows, months, onOpen }: { rows: CveRow[]; months: string[]; onOpen: (r: CveRow) => void }) {
  const W = 1200;
  const pad = 40;
  const bw = (W - pad * 2) / Math.max(1, months.length);
  const lanes: Record<string, number> = { CRITICAL: 40, HIGH: 75, MEDIUM: 110, LOW: 140 };
  const seen: Record<string, number> = {};
  const first = months[0] ?? "";
  return (
    <div className="reg-tl">
      <svg viewBox={`0 0 ${W} 190`} role="img" aria-label="CVEs on a timeline by published date and severity">
        <line x1={pad} x2={W - pad} y1={165} y2={165} stroke="var(--rule)" strokeWidth={2} />
        {months.map((m, i) => {
          const x = pad + i * bw;
          return (
            <g key={m}>
              <line x1={x} x2={x} y1={160} y2={170} stroke="var(--rule)" />
              {(m.endsWith("-01") || m.endsWith("-07")) && (
                <text x={x + 2} y={182} fontSize={10} fill="var(--muted)">
                  {m}
                </text>
              )}
            </g>
          );
        })}
        {Object.entries(lanes).map(([k, y]) => (
          <text key={k} x={0} y={y + 4} fontSize={10} fontWeight={800} fill={SEVC[k]}>
            {SEVERITY_WORD[k as Severity]}
          </text>
        ))}
        {rows.map((r) => {
          if (!r.severity || !lanes[r.severity] || r.published.slice(0, 7) < first) return null;
          const mi = months.indexOf(r.published.slice(0, 7));
          if (mi < 0) return null;
          const day = Number(r.published.slice(8, 10)) || 15;
          const x = pad + mi * bw + (day / 31) * bw;
          const key = `${r.severity}-${mi}-${Math.round(day / 4)}`;
          seen[key] = (seen[key] ?? 0) + 1;
          if (seen[key] > 5) return null;
          const y = lanes[r.severity] - (seen[key] - 1) * 5;
          return (
            <g key={r.id} className="reg-m" role="button" tabIndex={0} aria-label={r.id} onClick={() => onOpen(r)} onKeyDown={(e) => e.key === "Enter" && onOpen(r)}>
              <title>{`${r.id} (${r.published})${r.kev ? " · KEV" : ""}`}</title>
              <rect x={x - 2} y={y - 2} width={r.kev ? 8 : 4} height={r.kev ? 8 : 4} fill={r.kev ? "var(--accent)" : SEVC[r.severity]} fillOpacity={r.kev ? 1 : 0.7} />
            </g>
          );
        })}
      </svg>
      <p className="tiny muted">One mark per CVE since {first.slice(0, 4)} by published date and official severity (stacked where several land in the same days, capped at five). Larger red squares are in CISA KEV. Hover for the id, click to open.</p>
    </div>
  );
}

function CveDetail({ r }: { r: CveRow }) {
  const sevc = (r.severity && SEVC[r.severity]) || "var(--muted)";
  return (
    <div>
      <div className="eyebrow" style={{ color: sevc }}>
        {CATEGORY_LABEL[r.category]}
        {r.kev ? " · exploited in the wild (CISA KEV)" : ""}
      </div>
      <h2 className="mono" style={{ fontSize: "1.1rem", margin: "6px 0 10px" }}>
        {r.id}
      </h2>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {r.severity && SEVC[r.severity] ? (
          <span className="reg-sev" style={{ background: SEVC[r.severity], color: r.severity === "CRITICAL" ? "#fff" : "var(--ink)" }}>
            {SEVERITY_WORD[r.severity]} · CVSS {r.score !== null ? r.score.toFixed(1) : "—"}
          </span>
        ) : (
          <span className="reg-tt">unscored</span>
        )}
        {r.surface.map((s) => (
          <span key={s} className="reg-tt word">
            {SURFACE_LABEL[s]}
          </span>
        ))}
        {r.fix === "fixed" && <span className="reg-fix">✓ fix known</span>}
      </div>
      <p style={{ color: "var(--body)" }}>{r.summary}</p>
      <div className="tiny muted">Life of the record</div>
      <div className="reg-life">
        <div data-on="true">
          <b>Published</b>
          {r.published}
        </div>
        <div data-on={r.modified !== r.published}>
          <b>Last modified</b>
          {r.modified}
        </div>
        <div data-on={r.kev}>
          <b>KEV</b>
          {r.kev ? "listed" : "not listed"}
        </div>
        <div data-on={r.fix === "fixed"}>
          <b>Fix</b>
          {r.fix === "fixed" ? "version known" : "not stated"}
        </div>
      </div>
      <dl className="reg-dl">
        <dt>Products</dt>
        <dd>
          {r.products.length
            ? r.products.map((p) => (
                <span key={p} className="reg-pchip">
                  <i>{mark(p)}</i>
                  {p}
                </span>
              ))
            : "none by CPE"}
        </dd>
        <dt>Weakness</dt>
        <dd>
          {r.cwe.length
            ? r.cwe.map((c, i) => (
                <span key={c}>
                  {i ? ", " : ""}
                  <a href={`https://cwe.mitre.org/data/definitions/${c.replace("CWE-", "")}.html`} rel="noopener" className="mono">
                    {c}
                  </a>
                </span>
              ))
            : "—"}
        </dd>
        <dt>In this registry</dt>
        <dd>
          {r.agents > 0 ? `${r.agents} agent dossier${r.agents > 1 ? "s" : ""}` : ""}
          {r.agents > 0 && r.incidents > 0 ? " · " : ""}
          {r.incidents > 0 ? `${r.incidents} public trace${r.incidents > 1 ? "s" : ""}` : ""}
          {!r.agents && !r.incidents ? <span className="muted">no cross-links yet</span> : null}
        </dd>
      </dl>
      <div className="row" style={{ gap: 10, flexWrap: "wrap", margin: "14px 0" }}>
        <a className="btn primary" href={`${BASE}/cves/${cveSlug(r.id)}/`}>
          Full record →
        </a>
        <a className="btn" href={`https://www.cve.org/CVERecord?id=${r.id}`} rel="noopener">
          CVE.org
        </a>
        <a className="btn" href={`https://nvd.nist.gov/vuln/detail/${r.id}`} rel="noopener">
          NVD
        </a>
        <button type="button" className="btn" onClick={(e) => copyText(r.id, e.currentTarget)}>
          Copy id
        </button>
      </div>
      <p className="reg-note">The full record decodes the CVSS vector, lists the references (NVD's exploit-tagged ones dropped) and says why the CVE is listed. Severity, description and versions are the official record's; nothing here is a score of ours.</p>
    </div>
  );
}
