import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { BASAR_ACCENT, brandVars, onBrandTextColor } from '@/components/brand/brand-workspace'

/** WCAG 2.x AA minimum for normal-size text. */
const MIN_CONTRAST = 4.5

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8')

/** Resolves `--brand-hover` / `--brand-active` as globals.css declares them. */
function buttonShade(state: 'hover' | 'active', vars: Record<string, string>): string {
  const rule = new RegExp(
    `--brand-${state}:\\s*color-mix\\(in srgb, var\\(--brand\\) (\\d+)%, var\\((--[\\w-]+)\\)\\)`,
  ).exec(css)
  if (!rule) throw new Error(`--brand-${state} is not a mix of --brand and a variable`)
  const weight = Number(rule[1]) / 100
  const [brand, other] = [vars['--brand'], vars[rule[2]]]
  return `#${[1, 3, 5]
    .map((i) => {
      const mixed = parseInt(brand.slice(i, i + 2), 16) * weight + parseInt(other.slice(i, i + 2), 16) * (1 - weight)
      return Math.round(mixed).toString(16).padStart(2, '0')
    })
    .join('')}`
}

const RGB_STEPS = Array.from({ length: 16 }, (_, i) => (i * 17).toString(16).padStart(2, '0'))
const RGB_SWEEP = RGB_STEPS.flatMap((r) => RGB_STEPS.flatMap((g) => RGB_STEPS.map((b) => `#${r}${g}${b}`)))

describe('contrast helper', () => {
  it('matches known WCAG ratios', () => {
    expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })
})

describe('onBrandTextColor', () => {
  it.each([
    ['amber', '#F59E0B'],
    ['orange', '#F97316'],
    ['green', '#22C55E'],
    ['yellow', '#FDE047'],
    ['navy', '#1E3A8A'],
    ['white', '#FFFFFF'],
    ['black', '#000000'],
    ['default accent', BASAR_ACCENT],
  ])('is readable on %s (%s)', (_name, brand) => {
    const text = onBrandTextColor(brand)
    const ratio = contrast(text, brand)
    expect(ratio, `${text} on ${brand} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('is readable on every brand color across the RGB range', () => {
    const failing = RGB_SWEEP.filter((brand) => contrast(onBrandTextColor(brand), brand) < MIN_CONTRAST)
    expect(failing).toEqual([])
  })
})

describe('brand button shades', () => {
  it.each(['hover', 'active'] as const)('keep text readable on %s for every brand color', (state) => {
    const failing = RGB_SWEEP.filter((brand) => {
      const vars = brandVars(brand)
      return contrast(vars['--on-brand'], buttonShade(state, vars)) < MIN_CONTRAST
    })
    expect(failing).toEqual([])
  })
})
