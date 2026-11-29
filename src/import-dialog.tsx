import { useCallback, useEffect, useState } from "react"
import { CircleAlert, CircleX, Copy, Info, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { call, copyText, keyLabel, type Config } from "@/lib/api"
import { cn } from "@/lib/utils"

type Problem = {
  level: "error" | "warning" | "info"
  key: string | null
  message: string
  fix: string | null
  command: string | null
  chmod: string | null
}
type Checked = { config: Config | null; problems: Problem[] }

const ICONS = {
  error: <CircleX className="text-destructive" />,
  warning: <CircleAlert className="text-warning" />,
  info: <Info className="text-muted-foreground" />,
}

/** Paste a Config, see what's wrong with it and its scripts, then replace the current Config with it. */
export function ImportDialog({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onImport: (config: Config) => void
}) {
  const [text, setText] = useState("")
  const [checked, setChecked] = useState<Checked | null>(null)

  const check = useCallback(async (t: string) => {
    setChecked((await call<Checked>("check_import", { text: t })) ?? null)
  }, [])

  // Re-check shortly after typing stops, so pasting or editing updates the report.
  useEffect(() => {
    if (!open) return
    const id = setTimeout(() => void check(text), 250)
    return () => clearTimeout(id)
  }, [open, text, check])

  const close = (o: boolean) => {
    onOpenChange(o)
    if (!o) {
      setText("")
      setChecked(null)
    }
  }

  const makeExecutable = async (path: string) => {
    if ((await call("make_executable", { path })) !== undefined) await check(text)
  }

  const problems = checked?.problems ?? []
  const errors = problems.filter((p) => p.level === "error").length
  const warnings = problems.filter((p) => p.level === "warning").length
  const slots = checked?.config?.slots.length ?? 0

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent className="flex max-h-[calc(100%-2rem)] flex-col data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Import config</AlertDialogTitle>
          <AlertDialogDescription>
            Paste a Config copied with Copy config. It replaces your current one; you can undo it right after.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='{ "device": "…", "slots": [ … ] }'
          spellCheck={false}
          aria-label="Config JSON"
          className="h-36 min-h-24 w-full shrink-0 resize-y rounded-lg bg-field p-3 font-mono text-xs text-foreground outline-none select-text placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_var(--ring)]"
        />

        {checked && (
          <div className="flex min-h-0 flex-col gap-2">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-semibold">
                {!checked.config
                  ? "Can't import this"
                  : errors + warnings === 0
                    ? `Looks good: ${slots} ${slots === 1 ? "key" : "keys"}, every script ready`
                    : `${slots} ${slots === 1 ? "key" : "keys"}: ${[
                        errors && `${errors} won't run`,
                        warnings && `${warnings} ${warnings === 1 ? "warning" : "warnings"}`,
                      ]
                        .filter(Boolean)
                        .join(", ")}`}
              </span>
              <Button size="xs" variant="ghost" className="ml-auto text-muted-foreground" onClick={() => void check(text)}>
                <RefreshCw />
                Check again
              </Button>
            </div>
            {problems.length > 0 && (
              <ul className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
                {problems.map((p, i) => (
                  <li key={i} className="flex items-start gap-2.5 rounded-lg bg-background p-2.5 text-sm">
                    <span className="mt-0.5 shrink-0 [&_svg]:size-4">{ICONS[p.level]}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <p className="break-words">
                        {p.key && <span className="font-semibold">{keyLabel(p.key)}: </span>}
                        {p.message}
                      </p>
                      {p.fix && <p className="text-xs text-muted-foreground">{p.fix}</p>}
                      {(p.command || p.chmod) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {p.command && (
                            <code className="min-w-0 truncate rounded bg-field px-2 py-1 font-mono text-xs select-text">
                              {p.command}
                            </code>
                          )}
                          {p.command && (
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              title="Copy command"
                              aria-label="Copy command"
                              onClick={async () => (await copyText(p.command!)) && toast.success("Command copied")}
                            >
                              <Copy />
                            </Button>
                          )}
                          {p.chmod && (
                            <Button size="xs" variant="secondary" onClick={() => void makeExecutable(p.chmod!)}>
                              Make executable
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            disabled={!checked?.config}
            className={cn(errors > 0 && "bg-warning text-background hover:bg-warning/90")}
            onClick={() => {
              if (!checked?.config) return
              onImport(checked.config)
              close(false)
            }}
          >
            {errors > 0 ? "Import anyway" : "Import"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
