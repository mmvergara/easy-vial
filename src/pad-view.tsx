import { Plus, RotateCcw, RotateCw, TriangleAlert } from "lucide-react"
import { useEffect, useRef, useState, type CSSProperties } from "react"

import { basename, keyLabel, type PadKey, type Slot } from "@/lib/api"
import { cn } from "@/lib/utils"

/** Something on screen you can give a script: a key from the pad's layout, or a Learned key. */
export type Cap = {
  id: string
  code: number | null
  name: string | null
  /** Set when the cap comes from a Vial pad's layout. */
  key?: PadKey
}

/** Pixels per key unit; the pad layout shrinks below this to fit its space. */
const UNIT = 88
const MIN_UNIT = 44
const GAP = 6
/** Learned keys have no layout to fit, so they get wide caps that show script names whole. */
const LIST_CAP = { width: 116, height: 70 }

type CapProps = {
  cap: Cap
  slot: Slot | undefined
  executable: boolean
  selected: boolean
  /** Another selected cap sends the same key code, so this one shares its script. */
  linked: boolean
  disabled: boolean
  onSelect: () => void
  style?: CSSProperties
}

function Keycap({ cap, slot, executable, selected, linked, disabled, onSelect, style }: CapProps) {
  const knob = cap.key?.kind === "knob" ? cap.key : null
  const usable = cap.code !== null
  const script = slot?.script
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      style={style}
      title={script ?? undefined}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 overflow-hidden border border-transparent bg-field px-1 text-center transition-colors outline-none",
        "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        knob ? "rounded-full" : "rounded-lg border-b-4 border-b-background",
        script && "border-b-primary bg-primary/15 hover:bg-primary/25",
        !usable && "border-dashed border-border text-muted-foreground",
        linked && "ring-2 ring-success/40",
        selected && "ring-2 ring-success",
      )}
    >
      <span className="flex items-center gap-0.5 font-mono text-[11px] leading-none text-muted-foreground">
        {knob && (knob.clockwise ? <RotateCw className="size-3" /> : <RotateCcw className="size-3" />)}
        {usable ? keyLabel(cap.name) : "—"}
      </span>
      {script && (
        <span className="flex max-w-full items-center gap-0.5 text-[11px] leading-tight font-medium">
          {!executable && <TriangleAlert className="size-3 shrink-0 text-warning" />}
          <span className="line-clamp-2 break-words">{basename(script).replace(/\.sh$/, "")}</span>
        </span>
      )}
    </button>
  )
}

type ViewProps = {
  caps: Cap[]
  slotFor: (code: number | null) => { slot: Slot | undefined; executable: boolean }
  selected: string | null
  disabled: boolean
  onSelect: (id: string) => void
}

function capProps(cap: Cap, caps: Cap[], { slotFor, selected, disabled, onSelect }: ViewProps) {
  const selectedCode = caps.find((c) => c.id === selected)?.code ?? null
  return {
    cap,
    ...slotFor(cap.code),
    selected: cap.id === selected,
    linked: cap.id !== selected && cap.code !== null && cap.code === selectedCode,
    disabled,
    onSelect: () => onSelect(cap.id),
  }
}

/** The pad drawn as its Vial layout says: real positions, sizes and knobs. */
export function PadLayout(props: ViewProps) {
  const { caps } = props
  const keys = caps.flatMap((c) => (c.key ? [c.key] : []))
  // Start at the top-left key, so hiding knobs doesn't leave a gap.
  const left = Math.min(...keys.map((k) => k.x))
  const top = Math.min(...keys.map((k) => k.y))
  const cols = Math.max(...keys.map((k) => k.x + k.w)) - left
  const rows = Math.max(...keys.map((k) => k.y + k.h)) - top
  const box = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState(cols * UNIT)
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setSpace(e.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const unit = Math.max(MIN_UNIT, Math.min(UNIT, space / cols))
  return (
    <div ref={box} className="w-full">
      <div className="relative mx-auto" style={{ width: cols * unit, height: rows * unit }}>
      {caps.map((cap) => {
        const k = cap.key!
        return (
          <Keycap
            key={cap.id}
            {...capProps(cap, caps, props)}
            style={{
              position: "absolute",
              left: (k.x - left) * unit + GAP / 2,
              top: (k.y - top) * unit + GAP / 2,
              width: k.w * unit - GAP,
              height: k.h * unit - GAP,
              transform: k.r ? `rotate(${k.r}deg)` : undefined,
              transformOrigin: `${(k.rx - k.x) * unit - GAP / 2}px ${(k.ry - k.y) * unit - GAP / 2}px`,
            }}
          />
        )
      })}
      </div>
    </div>
  )
}

/** Learned keys in a row, for pads whose layout can't be read. */
export function KeyList({ onAdd, ...props }: ViewProps & { onAdd?: () => void }) {
  const size = LIST_CAP
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {props.caps.map((cap) => (
        <Keycap key={cap.id} {...capProps(cap, props.caps, props)} style={size} />
      ))}
      {onAdd && (
        <button
          type="button"
          disabled={props.disabled}
          onClick={onAdd}
          style={size}
          className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-[11px] text-muted-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <Plus className="size-4" />
          Add key
        </button>
      )}
    </div>
  )
}
