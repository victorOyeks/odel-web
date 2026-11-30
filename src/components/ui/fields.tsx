"use client";


import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icon";
import { useSearchPending } from "./live-search";

const box = (error?: ReactNode) =>
  cn(
    "w-full rounded-md bg-surface px-3.5 text-body-lg text-ink outline-none focus:outline-2 focus:outline-offset-0 focus:outline-focus disabled:bg-subtle disabled:text-ink-3",
    error ? "border-2 border-danger-line" : "border border-line-strong",
  );

function Help({ id, error, hint }: { id: string; error?: ReactNode; hint?: ReactNode }) {
  return (
    <>
      {error ? (
        <p id={`${id}-error`} className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-body-sm text-ink-2">
          {hint}
        </p>
      ) : null}
    </>
  );
}

const described = (id: string, error?: ReactNode, hint?: ReactNode) => [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;

export function TextArea({
  label,
  hint,
  error,
  className,
  id,
  ...rest
}: { label: ReactNode; hint?: ReactNode; error?: ReactNode; className?: string } & Omit<ComponentProps<"textarea">, "className">) {
  const auto = useId();
  const tid = id ?? auto;
  return (
    <div className={cn("flex w-full flex-col gap-1", className)}>
      <label htmlFor={tid} className="text-label text-ink">
        {label}
      </label>
      <textarea id={tid} aria-invalid={error ? true : undefined} aria-describedby={described(tid, error, hint)} className={cn(box(error), "min-h-28 py-3")} {...rest} />
      <Help id={tid} error={error} hint={hint} />
    </div>
  );
}

export function Checkbox({ label, hint, className, ...rest }: { label: ReactNode; hint?: ReactNode; className?: string } & Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <label className={cn("flex min-h-12 cursor-pointer items-start gap-3 py-2.5 md:min-h-0", className)}>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" {...rest} />
      <span className="flex flex-col gap-0.5">
        <span className="text-body-lg text-ink">{label}</span>
        {hint ? <span className="text-body-sm text-ink-2">{hint}</span> : null}
      </span>
    </label>
  );
}

/** A small search box for list pages (submits with the page's GET form). */
export function SearchBox({ name = "q", defaultValue, placeholder, label }: { name?: string; defaultValue?: string; placeholder: string; label: string }) {
  const pending = useSearchPending();
  return (
    <label className="relative flex w-full items-center sm:max-w-xs">
      <span className="sr-only">{label}</span>
      <Icon name="search" className="pointer-events-none absolute left-3 text-icon-2" />
      <input
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete="off"
        className="h-12 w-full rounded-full border border-transparent bg-subtle pr-10 pl-10 text-body-lg text-ink outline-none placeholder:text-ink-3 focus:border-focus md:h-10 md:text-body"
      />
      {pending ? (
        <span role="status" className="pointer-events-none absolute right-3 flex text-brand">
          <Icon name="progress_activity" size={20} className="spin" />
          <span className="sr-only">Searching</span>
        </span>
      ) : null}
    </label>
  );
}


type Opt = { value: string; label: string; disabled: boolean; group?: string };

const textOf = (n: ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join("") : isValidElement<{ children?: ReactNode }>(n) ? textOf(n.props.children) : "";

/** The <option>s (inside fragments and <optgroup>s too) as plain data. */
function optionsOf(children: ReactNode, group?: string, groupDisabled = false): Opt[] {
  const out: Opt[] = [];
  Children.toArray(children).forEach((c) => {
    if (!isValidElement(c)) return;
    if (c.type === Fragment) {
      out.push(...optionsOf((c.props as { children?: ReactNode }).children, group, groupDisabled));
    } else if (c.type === "optgroup") {
      const p = c.props as ComponentProps<"optgroup">;
      out.push(...optionsOf(p.children, p.label, groupDisabled || !!p.disabled));
    } else if (c.type === "option") {
      const p = c.props as ComponentProps<"option">;
      const label = p.label ?? textOf(p.children).trim();
      out.push({ value: p.value != null ? String(p.value) : label, label, disabled: groupDisabled || !!p.disabled, group });
    }
  });
  return out;
}

/**
 * The listbox behind SelectField, FilterSelect and InlineSelect (our own, not the browser's popup, which Chrome on a Mac
 * draws away from the box in its own font): it opens right under the box (above it when there is no room below), fits the
 * window and scrolls, is full width on a phone, ticks the current option, and takes the keyboard (arrows, Home/End, Enter,
 * Space, Escape, Tab) and type-ahead. Spread `trigger` on the box (a <button>) and render `popup` next to it.
 */
function useListbox({ opts, value, label, labelledBy, onPick }: { opts: Opt[]; value: string; label?: string; labelledBy?: string; onPick: (o: Opt) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();
  const optId = (i: number) => `${id}-o${i}`;

  // Place the list under the box (or above it), inside the window; follow the box while the page scrolls.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = btn.current?.getBoundingClientRect();
      const l = list.current;
      if (!b || !l) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const edge = vw < 640 ? 16 : 8;
      const gap = 4;
      if (vw < 640) {
        l.style.left = `${edge}px`;
        l.style.width = `${vw - edge * 2}px`;
        l.style.minWidth = "";
      } else {
        l.style.width = "";
        l.style.minWidth = `${b.width}px`;
        l.style.maxWidth = `${vw - edge * 2}px`;
        const w = l.offsetWidth;
        l.style.left = `${b.left + w > vw - edge ? Math.max(edge, b.right - w) : b.left}px`;
      }
      // Measuring the natural height drops max-height for a moment, which clamps scrollTop to 0: keep it.
      const kept = l.scrollTop;
      l.style.maxHeight = "";
      const natural = l.scrollHeight;
      const below = vh - b.bottom - gap - edge;
      const above = b.top - gap - edge;
      const up = natural > below && above > below;
      const room = Math.min(up ? above : below, 360);
      l.style.maxHeight = `${Math.max(room, 96)}px`;
      l.style.top = up ? "" : `${b.bottom + gap}px`;
      l.style.bottom = up ? `${vh - b.top + gap}px` : "";
      l.scrollTop = kept;
    };
    // The list's own scrolling must not re-place it (that reset it to the top, so long lists could not be scrolled).
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && list.current?.contains(e.target)) return;
      place();
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    list.current?.focus({ preventScroll: true });
    const off = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(optId(active))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  const enabled = (i: number) => opts[i] && !opts[i].disabled;
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < opts.length; i += dir) if (enabled(i)) return i;
    return from;
  };
  const edgeOpt = (dir: 1 | -1) => step(dir === 1 ? -1 : opts.length, dir);

  function show() {
    const i = opts.findIndex((o) => o.value === value);
    setActive(i >= 0 && enabled(i) ? i : edgeOpt(1));
    setOpen(true);
  }
  function close(refocus = true) {
    setOpen(false);
    if (refocus) btn.current?.focus();
  }
  function pick(i: number) {
    const o = opts[i];
    if (!o || o.disabled) return;
    close();
    if (o.value !== value) onPick(o);
  }
  function typeAhead(ch: string, now: number) {
    const t = typed.current;
    t.text = now - t.at > 700 ? ch : t.text + ch;
    t.at = now;
    const q = t.text.toLowerCase();
    const repeat = q.length > 1 && [...q].every((c) => c === q[0]); // "sss" cycles through the S options
    const needle = repeat ? q[0] : q;
    const startAt = q.length === 1 || repeat ? active + 1 : active;
    for (let k = 0; k < opts.length; k++) {
      const i = (startAt + k) % opts.length;
      if (enabled(i) && opts[i].label.toLowerCase().startsWith(needle)) return setActive(i);
    }
  }
  function onListKey(e: ReactKeyboardEvent) {
    const key = e.key;
    if (key === "ArrowDown") setActive((a) => step(a, 1));
    else if (key === "ArrowUp") setActive((a) => step(a, -1));
    else if (key === "Home" || key === "PageUp") setActive(edgeOpt(1));
    else if (key === "End" || key === "PageDown") setActive(edgeOpt(-1));
    else if (key === "Enter") pick(active);
    else if (key === "Escape") close();
    else if (key === "Tab") return setOpen(false);
    else if (key.length === 1 && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (key === " " && e.timeStamp - typed.current.at > 700) {
        typed.current.text = "";
        pick(active);
      } else typeAhead(key, e.timeStamp);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // Groups, in order, for the list.
  const groups: { label?: string; items: number[] }[] = [];
  opts.forEach((o, i) => {
    const g = groups[groups.length - 1];
    if (g && g.label === o.group) g.items.push(i);
    else groups.push({ label: o.group, items: [i] });
  });
  const row = (i: number) => {
    const o = opts[i];
    const sel = o.value === value;
    return (
      <div
        key={i}
        id={optId(i)}
        role="option"
        aria-selected={sel}
        aria-disabled={o.disabled || undefined}
        data-value={o.value}
        onPointerDown={(e) => e.preventDefault()}
        onPointerMove={() => enabled(i) && active !== i && setActive(i)}
        onClick={() => pick(i)}
        className={cn(
          "flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-body md:min-h-10",
          i === active && !o.disabled && "bg-subtle",
          o.disabled ? "cursor-not-allowed text-ink-3" : sel ? "font-semibold text-brand" : "text-ink",
        )}
      >
        <span className="min-w-0 flex-1">{o.label}</span>
        {sel ? <Icon name="check" size={20} className="shrink-0 text-brand" /> : <span className="size-5 shrink-0" />}
      </div>
    );
  };

  const trigger = {
    ref: btn,
    type: "button" as const,
    "aria-haspopup": "listbox" as const,
    "aria-expanded": open,
    "aria-controls": open ? `${id}-list` : undefined,
    onClick: () => (open ? close() : show()),
    onKeyDown: (e: ReactKeyboardEvent) => {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        if (!open) show();
      }
    },
  };
  const popup = open ? (
    <div
      ref={list}
      id={`${id}-list`}
      role="listbox"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      tabIndex={-1}
      aria-activedescendant={enabled(active) ? optId(active) : undefined}
      onKeyDown={onListKey}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node) && e.relatedTarget !== btn.current) setOpen(false);
      }}
      className="fixed z-50 flex w-max flex-col overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface p-1 font-normal text-ink shadow-pop outline-none"
    >
      {groups.map((g, gi) =>
        g.label ? (
          <div key={gi} role="group" aria-labelledby={`${id}-g${gi}`} className="flex flex-col">
            <div id={`${id}-g${gi}`} className="px-3 pt-2 pb-1 text-label-sm text-ink-2">
              {g.label}
            </div>
            {g.items.map(row)}
          </div>
        ) : (
          <Fragment key={gi}>{g.items.map(row)}</Fragment>
        ),
      )}
    </div>
  ) : null;
  return { open, trigger, popup, focus: () => btn.current?.focus() };
}

/**
 * Compact filter select for list toolbars: "Label: Value ▾", with the listbox above. A hidden native <select> with the same
 * name and options stays the form's field: a choice sets its value and fires input and change on it, exactly as the native
 * one did, so LiveSearchForm (and plain GET forms) work unchanged.
 */
export function FilterSelect({ label, name, defaultValue, children }: { label: string; name: string; defaultValue?: string; children: ReactNode }) {
  const opts = optionsOf(children);
  const first = opts.find((o) => !o.disabled)?.value ?? "";
  const initial = defaultValue != null && opts.some((o) => o.value === defaultValue) ? defaultValue : first;
  const [value, setValue] = useState(initial);
  const [seenDefault, setSeenDefault] = useState(defaultValue);
  if (seenDefault !== defaultValue) {
    // the page came back with another filter (a link, Back): show what the address says
    setSeenDefault(defaultValue);
    setValue(initial);
  }
  const select = useRef<HTMLSelectElement>(null);
  const current = opts.find((o) => o.value === value);
  const lb = useListbox({
    opts,
    value,
    label,
    onPick: (o) => {
      setValue(o.value);
      fire(select.current, o.value);
    },
  });

  useEffect(() => {
    if (select.current && select.current.value !== value) select.current.value = value;
  }, [value]);

  return (
    <>
      <button
        {...lb.trigger}
        className="relative flex h-12 min-w-0 cursor-pointer items-center gap-1 rounded-md border border-line-strong bg-surface pr-9 pl-3 text-left text-body outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus md:h-10"
      >
        <span className="shrink-0 text-ink-2">{label}:</span>
        {/* every option sits in the same cell, only the current one visible: the box is as wide as the longest, like a native select */}
        <span className="grid min-w-0 flex-1 font-semibold text-ink">
          {opts.map((o, i) => (
            <span key={i} className={cn("col-start-1 row-start-1 truncate", o.value !== current?.value && "invisible")}>
              {o.label}
            </span>
          ))}
        </span>
        <Icon name="expand_more" className="pointer-events-none absolute right-2.5 text-icon-2" />
      </button>
      <select ref={select} name={name} defaultValue={initial} hidden aria-hidden="true" tabIndex={-1}>
        {children}
      </select>
      {lb.popup}
    </>
  );
}

/** Puts a value on a native select and fires input and change, as a choice in the browser's own popup does. */
function fire(s: HTMLSelectElement | null, value: string) {
  if (!s) return;
  s.value = value;
  s.dispatchEvent(new Event("input", { bubbles: true }));
  s.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Form select with the text-field look: label above, hint and error below. The box opens our own listbox (the same one as
 * FilterSelect, not the browser's popup, which Chrome on a Mac draws away from the box in its own font). A native <select>
 * with the caller's props (name, value or defaultValue, onChange, required, form) lies invisibly over the box: a choice
 * sets its value and fires input and change on it, so `onChange={(e) => set(e.target.value)}`, controlled values and plain
 * forms work as before, and the browser's "Please select" message for a required field points at the box.
 */
export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  id,
  value: controlled,
  defaultValue,
  disabled,
  autoFocus,
  "aria-busy": busy,
  ...native
}: { label: ReactNode; hint?: ReactNode; error?: ReactNode; className?: string; children: ReactNode } & Omit<ComponentProps<"select">, "className" | "multiple">) {
  const auto = useId();
  const sid = id ?? auto;
  const opts = optionsOf(children);
  const first = opts.find((o) => !o.disabled)?.value ?? "";
  const isControlled = controlled !== undefined;
  const [own, setOwn] = useState(() => (defaultValue != null ? String(defaultValue) : first));
  const raw = isControlled ? String(controlled ?? "") : own;
  // like a native select: a value with no option shows the first one
  const value = opts.some((o) => o.value === raw) ? raw : first;
  const current = opts.find((o) => o.value === value);
  const select = useRef<HTMLSelectElement>(null);
  const lb = useListbox({
    opts,
    value,
    labelledBy: `${sid}-label`,
    onPick: (o) => {
      if (!isControlled) setOwn(o.value);
      fire(select.current, o.value);
    },
  });
  return (
    <div className={cn("flex w-full flex-col gap-1", className)}>
      <label id={`${sid}-label`} htmlFor={sid} className="text-label text-ink">
        {label}
      </label>
      <div className="relative">
        <button
          {...lb.trigger}
          id={sid}
          role="combobox"
          disabled={disabled}
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={described(sid, error, hint)}
          aria-busy={busy}
          className={cn(box(error), "flex h-12 cursor-pointer items-center pr-10 text-left disabled:cursor-not-allowed")}
        >
          <span className="min-w-0 flex-1 truncate">{current?.label ?? " "}</span>
        </button>
        <select
          ref={select}
          {...native}
          {...(isControlled ? { value: controlled } : { defaultValue })}
          disabled={disabled}
          aria-hidden="true"
          tabIndex={-1}
          onFocus={() => lb.focus()}
          className="pointer-events-none absolute inset-0 size-full opacity-0"
        >
          {children}
        </select>
        <Icon name="expand_more" className="pointer-events-none absolute top-3.5 right-3 text-icon-2" />
        {lb.popup}
      </div>
      <Help id={sid} error={error} hint={hint} />
    </div>
  );
}

/**
 * A small select with no visible label (the label is for screen readers), for a value inside a row or a toolbar: Core or
 * elective on a programme row, the player's speed. Same listbox as SelectField; `className` styles the box.
 */
export function InlineSelect({ label, value, onChange, children, className }: { label: string; value: string | number; onChange: (value: string) => void; children: ReactNode; className?: string }) {
  const opts = optionsOf(children);
  const v = String(value);
  const current = opts.find((o) => o.value === v) ?? opts.find((o) => !o.disabled);
  const lb = useListbox({ opts, value: current?.value ?? "", label, onPick: (o) => onChange(o.value) });
  return (
    <span className="relative inline-flex">
      <button {...lb.trigger} aria-label={label} className={cn("flex cursor-pointer items-center gap-0.5 pr-1 text-left outline-none focus-visible:outline-2 focus-visible:outline-focus", className)}>
        <span className="truncate">{current?.label}</span>
        <Icon name="expand_more" size={20} className="pointer-events-none shrink-0 opacity-70" />
      </button>
      {lb.popup}
    </span>
  );
}
