// A row of month bars that are also buttons: click one to filter to that month, again to lift it.
import { useId } from "react";

export interface SparklineProps {
  months: string[];
  counts: number[];
  /** months carrying a secondary mark (e.g. a KEV addition), drawn as a red cap */
  marks?: boolean[];
  active: string | null;
  onPick: (month: string) => void;
  label: string;
}

export default function Sparkline({ months, counts, marks, active, onPick, label }: SparklineProps) {
  const W = 400;
  const pad = 4;
  const n = Math.max(1, months.length);
  const bw = (W - pad * 2) / n;
  const max = Math.max(1, ...counts);
  const id = useId();
  return (
    <svg className="reg-spark" viewBox={`0 0 ${W} 90`} role="group" aria-labelledby={id}>
      <title id={id}>{label}</title>
      {months.map((mo, i) => {
        const h = (counts[i] / max) * 60;
        const x = pad + i * bw;
        const on = active === mo;
        return (
          <g
            key={mo}
            className="reg-bar"
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={`${mo}: ${counts[i]}`}
            onClick={() => onPick(mo)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(mo);
              }
            }}
          >
            <title>{`${mo}: ${counts[i]}`}</title>
            <rect x={x + 1} y={70 - h} width={Math.max(1, bw - 2)} height={h} fill={on ? "var(--accent)" : "var(--ink)"} opacity={on ? 1 : 0.75} />
            {marks?.[i] && <rect x={x + 1} y={64 - h} width={Math.max(1, bw - 2)} height={4} fill="var(--accent)" />}
            <rect x={x} y={0} width={bw} height={72} fill="transparent" />
          </g>
        );
      })}
      {months.map((mo, i) =>
        mo.endsWith("-01") || i === 0 ? (
          <text key={`l${mo}`} x={pad + i * bw + 1} y={84} fontSize={9} fill="var(--muted)">
            {mo.slice(0, 4)}
          </text>
        ) : null,
      )}
      <line x1={pad} x2={W - pad} y1={70.5} y2={70.5} stroke="var(--rule-soft)" />
    </svg>
  );
}
