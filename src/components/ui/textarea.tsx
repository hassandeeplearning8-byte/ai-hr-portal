"use client"

import * as React from "react"
import { cn } from "cn"

function Textarea({
  className,
  onInput,
  value,
  defaultValue,
  ...props
}: React.ComponentProps<"textarea">) {
  const internalRef = React.useRef<HTMLTextAreaElement>(null)

  const syncHeight = React.useCallback(() => {
    const el = internalRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.max(el.scrollHeight, 80)}px`
  }, [])

  React.useEffect(() => {
    syncHeight()
  }, [value, defaultValue, syncHeight])

  const handleInput: NonNullable<React.ComponentProps<"textarea">["onInput"]> = (e) => {
    syncHeight()
    onInput?.(e)
  }

  return (
    <textarea
      ref={internalRef}
      data-slot="textarea"
      value={value}
      defaultValue={defaultValue}
      onInput={handleInput}
      className={cn(
        "flex field-sizing-content min-h-20 w-full resize-y overflow-hidden rounded-lg border border-input bg-transparent px-3 py-2 text-base leading-relaxed transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
