'use client'

/**
 * The app wears the brand. One wrapper sets --brand and its companions from
 * kit colors[0]; descendants re-mix hover, ring, and weak fills.
 *
 * Accent only — never paint a large surface or body copy with the raw hex.
 * The same vars are copied onto documentElement so Radix portals (dialogs,
 * toasts) still resolve the workspace accent.
 */
import * as React from 'react'
import { useEffect } from 'react'

/** Basar's own default accent (petrol) when a brand has no kit color yet. */
export const BASAR_ACCENT = '#1E6E82'

/**
 * Black or white text for a solid `--brand` fill, whichever contrasts more.
 * Pure black, not ink: with a lighter dark, some mid-tones miss WCAG AA (4.5:1) both ways.
 */
export function onBrandTextColor(hex: string): string {
  const c = normalizeHex(hex)
  if (!c) return '#FFFFFF'
  const toLinear = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
  const r = toLinear(parseInt(c.slice(0, 2), 16) / 255)
  const g = toLinear(parseInt(c.slice(2, 4), 16) / 255)
  const b = toLinear(parseInt(c.slice(4, 6), 16) / 255)
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const contrastWithWhite = 1.05 / (luminance + 0.05)
  const contrastWithBlack = (luminance + 0.05) / 0.05
  return contrastWithBlack > contrastWithWhite ? '#000000' : '#FFFFFF'
}

/**
 * Accent variables for one brand fill. Hover and active shades (globals.css) mix
 * toward `--brand-shade`, which must move the fill away from the text color.
 */
export function brandVars(brand: string) {
  const onBrand = onBrandTextColor(brand)
  return {
    '--brand': brand,
    '--on-brand': onBrand,
    '--brand-shade': onBrand === '#FFFFFF' ? '#000000' : '#FFFFFF',
  }
}

/** Accepts #abc / #aabbcc / aabbcc. Returns 6 hex chars, or null if invalid. */
export function normalizeHex(input: string): string | null {
  if (!input) return null
  let c = input.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(c)) c = c.split('').map((x) => x + x).join('')
  return /^[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null
}

/** Same rule as backend KitAnswers.colors: # plus exactly six hex digits. */
export function isKitColor(input: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(input)
}

export function formatHex(input: string): string {
  const c = normalizeHex(input)
  return c ? `#${c}` : input
}

export interface BrandWorkspaceProps {
  color?: string | null
  className?: string
  children: React.ReactNode
  /** When false, only the wrapper is re-skinned. Nested previews must not own documentElement. */
  syncRoot?: boolean
}

export function BrandWorkspace({
  color,
  className,
  children,
  syncRoot = true,
}: BrandWorkspaceProps) {
  const normalized = normalizeHex(color ?? '')
  const brand = normalized ? `#${normalized}` : BASAR_ACCENT

  useEffect(() => {
    if (!syncRoot) return
    const root = document.documentElement
    const previous = Object.entries(brandVars(brand)).map(([name, value]) => {
      const before = root.style.getPropertyValue(name)
      root.style.setProperty(name, value)
      return [name, before] as const
    })
    return () => {
      for (const [name, before] of previous) {
        if (before) root.style.setProperty(name, before)
        else root.style.removeProperty(name)
      }
    }
  }, [brand, syncRoot])

  return (
    <div
      className={className}
      style={brandVars(brand) as React.CSSProperties}
    >
      {children}
    </div>
  )
}
