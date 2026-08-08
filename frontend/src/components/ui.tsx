/* Shared interface primitives.
 *
 * These exist because the same button, tab strip, and section heading were
 * being re-spelled as raw class strings in a dozen places, and had drifted:
 * three different paddings, two different hover colors, no press feedback
 * anywhere. Everything visual about a control now lives here, so a change
 * lands once instead of a dozen times.
 */
import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "neutral" | "active" | "warn" | "danger" | "ghost";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  // Default: an outlined control that recedes until pointed at.
  neutral:
    "border border-line-strong text-ink-2 hover:bg-panel-2 hover:text-ink",
  // Toggled on. Accent-tinted rather than filled, so a row of toggles
  // doesn't out-shout the live signal colors it sits next to.
  active: "border border-accent bg-accent/10 text-accent hover:bg-accent/15",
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
