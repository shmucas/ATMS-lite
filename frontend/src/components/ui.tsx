/* Shared interface primitives.
 *
 * These exist because the same button, tab strip, and section heading were
 * being re-spelled as raw class strings in a dozen places, and had drifted:
 * three different paddings, two different hover colors, no press feedback
 * anywhere. Everything visual about a control now lives here, so a change
 * lands once instead of a dozen times.
 */
import clsx from "clsx";
import { useEffect } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant =
  | "neutral"
  | "primary"
  | "active"
  | "warn"
  | "danger"
  | "ghost";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  // Default: an outlined control that recedes until pointed at.
  neutral:
    "border border-line-strong text-ink-2 hover:bg-panel-2 hover:text-ink",
  // Toggled on. Accent-tinted rather than filled, so a row of toggles
  // doesn't out-shout the live signal colors it sits next to.
  active: "border border-accent bg-accent/10 text-accent hover:bg-accent/15",
  // The one affirmative action in a group. Rare by design.
  primary: "bg-accent text-black hover:brightness-110",
  // Armed / held: the same amber the UI already uses for "degraded".
  warn: "bg-degraded text-black hover:brightness-110",
  danger: "bg-offline text-white hover:brightness-110",
  ghost: "text-ink-3 hover:text-ink hover:bg-panel-2",
};

const SIZES: Record<Size, string> = {
  sm: "rounded-md px-3 py-1.5 text-xs",
  md: "rounded-lg px-3.5 py-2 text-xs",
};

export function Button({
  variant = "neutral",
  size = "sm",
  className,
  ...rest
}: {
  variant?: Variant;
  size?: Size;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={clsx(
        "font-semibold whitespace-nowrap transition-[background-color,color,border-color,transform] duration-100 ease-[var(--ease-out-soft)]",
        // Feedback on press, not on release: the scale lands on pointer-down.
        "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        SIZES[size],
        VARIANTS[variant],
        className,
      )}
    />
  );
}

/* A square target for an icon alone. Kept separate from Button because the
   padding is symmetric and the label lives in aria-label, not in children. */
export function IconButton({
  label,
  className,
  children,
  ...rest
}: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={rest.title ?? label}
      {...rest}
      className={clsx(
        "rounded-md p-1.5 text-ink-3 transition-colors duration-100 hover:bg-panel-2 hover:text-ink active:scale-[0.94]",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* The dismiss control every drawer, sheet, and dialog carries. Each one
   used to inline its own copy of the same cross. */
export function CloseButton({
  onClick,
  label = "Close",
}: {
  onClick: () => void
  label?: string
}) {
  return (
    <IconButton label={label} onClick={onClick}>
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    </IconButton>
  );
}

/* Header bar shared by the drawers and sheets: title on the left, an
   optional subtitle under it, actions on the right. */
export function PanelHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h2 className="truncate text-base font-bold text-ink">{title}</h2>
          {badge}
        </div>
        {subtitle && (
          <div className="fine mt-0.5 truncate text-ink-3">{subtitle}</div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">{actions}</div>
    </div>
  );
}

/* Confirmation for a destructive, irreversible action. Reserved for
   exactly that: a dialog on every action trains people to click through.
   Dimming the background pushes the app back so the decision is the only
   thing in focus, and clicking the scrim cancels. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  error,
  onConfirm,
  onCancel,
}: {
  title: ReactNode;
  body?: ReactNode;
  confirmLabel: string;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Escape cancels, the conventional way out of a modal.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    // Fixed, not absolute: mounted inside a drawer, an absolute scrim
    // covers only that column and the dialog sits off-center. The z index
    // clears the header so nothing outranks the decision.
    <div
      className="enter-fade fixed inset-0 z-[1200] flex items-center justify-center bg-black/50"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="enter-dialog w-[340px] rounded-xl border border-line-strong bg-panel p-4 shadow-overlay"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-sm font-semibold text-ink">{title}</div>
        {body && <div className="mt-1.5 text-xs text-ink-2">{body}</div>}
        {error && <Notice className="mt-3">{error}</Notice>}
        <div className="mt-4 flex justify-end gap-2">
          {/* Focus lands on Cancel, never on the destructive button: Enter
              on an unread dialog must not delete anything. */}
          <Button size="md" onClick={onCancel} autoFocus>
            Cancel
          </Button>
          <Button size="md" variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* Centered placeholder for an empty list or a panel with no data yet. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center text-sm text-ink-3">{children}</div>
  );
}

/* Underlined tab strip. The three drawers each had their own copy that had
   already drifted apart in padding and hover color. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={clsx("flex gap-1 border-b border-line px-3", className)}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={clsx(
            // The active underline is drawn on every tab in the theme color
            // so switching tabs shifts a color, not the text baseline.
            "-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors duration-100",
            value === t.id
              ? "border-accent text-ink"
              : "border-transparent text-ink-3 hover:text-ink-2",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* Heading over a group of readouts. */
export function SectionLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={clsx("section-label", className)}>{children}</div>;
}

/* A status word tinted by its own color, on a wash of the same color. */
export function Pill({
  color,
  children,
  dot = true,
}: {
  color: string;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{
        background: `color-mix(in srgb, ${color} 15%, transparent)`,
        color,
      }}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: color }}
        />
      )}
      {children}
    </span>
  );
}

/* Inline error / warning block. Same shape wherever a request fails. */
export function Notice({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "warn";
  children: ReactNode;
  className?: string;
}) {
  // Spelled out rather than interpolated: Tailwind scans source text for
  // class names, so a composed `border-${color}/30` is never generated.
  return (
    <div
      className={clsx(
        "rounded-md px-3 py-2 text-xs",
        tone === "error"
          ? "border border-offline/30 bg-offline/10 text-offline"
          : "border border-degraded/30 bg-degraded/10 text-degraded",
        className,
      )}
    >
      {children}
    </div>
  );
}
