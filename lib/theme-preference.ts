export type ThemePreference = 'light' | 'dark' | 'system'

export const THEME_STORAGE_KEY = 'theme'

export function normalizeThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  return 'system'
}

export function resolveThemeIsLight(pref: ThemePreference): boolean {
  if (pref === 'light') return true
  if (pref === 'dark') return false
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-color-scheme: light)').matches
}

export function applyThemePreference(pref: ThemePreference) {
  if (typeof document === 'undefined') return
  const light = resolveThemeIsLight(pref)
  document.documentElement.classList.toggle('light', light)
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    return normalizeThemePreference(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

export function writeStoredThemePreference(pref: ThemePreference) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref)
  } catch {
    /* localStorage indisponível */
  }
}

/** Um toque no ícone: se automático, grava o oposto do resolvido; senão alterna claro/escuro. */
export function toggleThemePreference(current: ThemePreference): ThemePreference {
  const resolvedLight = resolveThemeIsLight(current)
  return resolvedLight ? 'dark' : 'light'
}

export const THEME_MENU_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
  { id: 'system', label: 'Automático (do sistema)' },
]

export function themeMenuLabel(pref: ThemePreference): string {
  return THEME_MENU_OPTIONS.find((o) => o.id === pref)?.label || 'Automático (do sistema)'
}
