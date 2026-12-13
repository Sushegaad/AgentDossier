// Shared bits for the two registry islands (Traces, CVEs): month arithmetic, clipboard, truncation.

/** Every YYYY-MM from a to b inclusive. */
export function monthsBetween(a: string, b: string): string[] {
  const out: string[] = [];
  let [y, m] = a.split("-").map(Number);
  const [Y, M] = b.split("-").map(Number);
  while (y < Y || (y === Y && m <= M)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function cut(s: string | null | undefined, n: number): string {
  const t = s ?? "—";
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
}

/** Copy to the clipboard; the button says "copied" for a moment. Fails quietly where clipboard is refused. */
export function copyText(text: string, button?: HTMLElement | null): void {
  if (!navigator.clipboard) return;
  navigator.clipboard
    .writeText(text)
    .then(() => {
      if (!button) return;
      const was = button.textContent;
      button.textContent = "copied";
      window.setTimeout(() => {
        button.textContent = was;
      }, 900);
    })
    .catch(() => {});
}

/** Two-letter mark for a product chip: "Open WebUI" → OW, "n8n" → N8. */
export function mark(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
  const m = words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2);
  return m.toUpperCase();
}
