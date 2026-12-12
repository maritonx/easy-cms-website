import type { ThemeRegistrationRaw } from 'shiki'
// One theme, imported as a module: the search index script loads this file as CommonJS, where a
// top-level await of bundledThemes fails.
import base from 'shiki/themes/vitesse-dark.mjs'

/**
 * Colours of vitesse-dark that are under 4.5:1 on the code panels (#08110e to #13201c), and the
 * lighter shade of each that passes on both.
 */
const LIGHTER: Record<string, string> = {
  '#666666': '#8d8d8d', // brackets, delimiters, operators
  '#758575dd': '#8a9a8a', // comments
  '#c98a7d77': '#b0877f', // the quotes around a string
  '#b8a96577': '#9d9470', // the quotes around a property name
  '#6872ab': '#8b94c8', // type names
}

const tokenColors = (base.tokenColors ?? []).map((rule) => {
  const lighter = rule.settings.foreground && LIGHTER[rule.settings.foreground]
  return lighter ? { ...rule, settings: { ...rule.settings, foreground: lighter } } : rule
})

/** The Shiki theme of every code panel; panels stay dark in both site themes. */
export const CODE_THEME: ThemeRegistrationRaw = { ...base, name: 'easy-cms-dark', settings: tokenColors, tokenColors }
