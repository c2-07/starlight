export type ThemeId = 'daylight' | 'paper' | 'matcha' | 'dusk' | 'charcoal' | 'slate'

export interface ThemeSwatch {
  side: string
  canvas: string
  card: string
  accent: string
  line: string
  ink: string
}

export interface ThemeDefinition {
  id: ThemeId
  name: string
  scheme: 'light' | 'dark'
  swatch: ThemeSwatch
}

export const defaultTheme: ThemeId = 'daylight'

export const themes: readonly ThemeDefinition[] = [
  {
    id: 'daylight',
    name: 'Daylight',
    scheme: 'light',
    swatch: {
      side: '#f5f5f4',
      canvas: '#ffffff',
      card: '#ececeb',
      accent: '#1370dc',
      line: '#e4e4e7',
      ink: '#202022',
    },
  },
  {
    id: 'paper',
    name: 'Warm Paper',
    scheme: 'light',
    swatch: {
      side: '#efe8dc',
      canvas: '#faf6ee',
      card: '#e7dfd0',
      accent: '#b44f24',
      line: '#e1d7c6',
      ink: '#2a221b',
    },
  },
  {
    id: 'matcha',
    name: 'Matcha',
    scheme: 'light',
    swatch: {
      side: '#e6ede3',
      canvas: '#f4f7f1',
      card: '#dbe5d6',
      accent: '#2b6e4c',
      line: '#d3dfd0',
      ink: '#1d2821',
    },
  },
  {
    id: 'dusk',
    name: 'Warm Dusk',
    scheme: 'light',
    swatch: {
      side: '#efe4e2',
      canvas: '#faf4f2',
      card: '#e7d9d6',
      accent: '#9e3d62',
      line: '#e1d1cf',
      ink: '#2a2025',
    },
  },
  {
    id: 'charcoal',
    name: 'Warm Charcoal',
    scheme: 'dark',
    swatch: {
      side: '#131211',
      canvas: '#1b1a18',
      card: '#2d2a26',
      accent: '#e3a84f',
      line: '#3a3630',
      ink: '#f0ede6',
    },
  },
  {
    id: 'slate',
    name: 'Deep Slate',
    scheme: 'dark',
    swatch: {
      side: '#0f131a',
      canvas: '#161b24',
      card: '#262f40',
      accent: '#6ea8ff',
      line: '#323e54',
      ink: '#eaf0f8',
    },
  },
]

const themeIds = new Set<string>(themes.map((t) => t.id))

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && themeIds.has(value)
}

export function themeById(id: ThemeId): ThemeDefinition {
  return themes.find((t) => t.id === id) || themes[0]
}

function hexLuminance(hex: string): number | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const raw = match[1]
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw
  const channels = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function resolveTheme(value: unknown, legacyBackground?: unknown): ThemeId {
  if (isThemeId(value)) return value
  if (typeof legacyBackground === 'string') {
    const lum = hexLuminance(legacyBackground)
    if (lum !== null && lum < 0.18) return 'charcoal'
  }
  return defaultTheme
}
