// A right-hand detail panel: the row's record without leaving the list. Esc or the scrim closes it.
import { useEffect, type ReactNode } from "react";

export default function Drawer({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <>
      <div className="reg-scrim" data-open={open} onClick={onClose} aria-hidden="true" />
      <aside className="reg-drawer" data-open={open} aria-label={label}>
        {open && (
          <>
            <button type="button" className="reg-x" onClick={onClose} aria-label="Close">
              ×
            </button>
            {children}
          </>
        )}
      </aside>
    </>
  );
}
