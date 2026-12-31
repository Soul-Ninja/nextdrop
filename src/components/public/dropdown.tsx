"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown } from "lucide-react";

// One dropdown for the whole site, drawn like the country picker: a raised panel, a scrolling list with a soft fade,
// the chosen option in crimson with a check. Before scripts run, a plain <select> stands in so forms still work.
export type Option = {value: string; label: string; danger?: boolean};
type Props = {
  options: Option[]; label: string; triggerClass?: string; align?: "left" | "right";
  name?: string; defaultValue?: string; value?: string; onChange?: (value: string) => void;
  /** Submit the enclosing form when the choice changes (filters that apply at once). */
  submit?: boolean;
};

const hydrated = () => () => {};
export function Dropdown({options, label, triggerClass = "control", align = "left", name, defaultValue, value, onChange, submit}: Props) {
  const ready = useSyncExternalStore(hydrated, () => true, () => false);
  const [own, setOwn] = useState(defaultValue ?? options[0]?.value ?? "");
  const current = value ?? own;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const [right, setRight] = useState(false);
  const [room, setRoom] = useState<number | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({text: "", at: 0});
  const id = useId();
  const chosen = options.find(o => o.value === current) ?? options[0];

  const show = () => {
    const box = button.current?.getBoundingClientRect();
    // Line up from the right edge when a left-aligned panel (up to 20rem) would run off the screen.
    setRight(!!box && box.left + 320 > window.innerWidth);
    // Open upward when the space below would cut the list short, and keep the panel clear of the phone tab bar.
    if (box) {
      const below = window.innerHeight - box.bottom - (window.innerWidth <= 700 ? 84 : 16);
      const opensUp = below < Math.min(340, options.length * 44 + 24) && box.top > below;
      setUp(opensUp);
      setRoom(Math.max(140, Math.min(336, opensUp ? box.top - 16 : below)));
    }
    setActive(Math.max(0, options.findIndex(o => o.value === current)));
    setOpen(true);
  };
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus(); };
  const pick = (next: string) => {
    if (value === undefined) setOwn(next);
    close();
    if (next !== current) onChange?.(next);
    // After the render that writes the new value into the hidden input.
    if (submit && next !== current) setTimeout(() => root.current?.closest("form")?.requestSubmit(), 0);
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => { if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({block: "nearest"}); }, [active, open]);

  const onListKey = (event: React.KeyboardEvent) => {
    const last = options.length - 1;
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive(i => Math.min(i + 1, last)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (event.key === "Home") { event.preventDefault(); setActive(0); }
    else if (event.key === "End") { event.preventDefault(); setActive(last); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (options[active]) pick(options[active].value); }
    else if (event.key === "Tab") close(false);
    else if (event.key.length === 1) {
      // Type to jump: "20" finds 2020, "dr" finds Drama.
      const now = event.timeStamp;
      typed.current = {text: (now - typed.current.at < 700 ? typed.current.text : "") + event.key.toLowerCase(), at: now};
      const hit = options.findIndex(o => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    }
  };

  if (!ready) return <>
    <select name={name} defaultValue={current} aria-label={label} className={"dd-native " + triggerClass}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </>;

  return <div className="dd" ref={root} data-open={open || undefined}>
    {name && <input type="hidden" name={name} value={current}/>}
    <button ref={button} type="button" className={"dd-trigger " + triggerClass} aria-haspopup="listbox" aria-expanded={open}
      aria-label={`${label}: ${chosen?.label ?? ""}`} onClick={() => open ? close() : show()}
      onKeyDown={event => { if (["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); show(); } }}>
      <span className="dd-value">{chosen?.label}</span>
      <ChevronDown aria-hidden="true" size={16} className="dd-chevron"/>
    </button>
    {open && <ul ref={list} id={id} role="listbox" tabIndex={-1} aria-label={label} onKeyDown={onListKey}
      aria-activedescendant={`${id}-${active}`} className="dd-panel" style={room ? {maxHeight: room} : undefined} data-align={right ? "right" : align} data-up={up || undefined}>
      {options.map((o, i) => <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === current} data-index={i}
        data-active={i === active || undefined} data-danger={o.danger || undefined} onPointerMove={() => setActive(i)} onClick={() => pick(o.value)}>
        <span className="dd-label">{o.label}</span>
        {o.value === current && <Check aria-hidden="true" size={15} className="dd-check"/>}
      </li>)}
    </ul>}
  </div>;
}
