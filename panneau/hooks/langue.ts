import type { Lang } from '../types'

export const LANGS: { id: Lang; name: string }[] = [
  { id: 'fr', name: 'Français' },
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
]

export type Words = (fr: string, en: string, es: string) => string
export const words = (lang: Lang): Words => (fr, en, es) => ({ fr, en, es })[lang]
