export type Source = 'chatgpt' | 'gemini' | 'claude' | 'claude-code' | 'fichiers'
export type Lang = 'fr' | 'en' | 'es'
/** `id` : l'adresse de la discussion, le nom du fichier ou l'identifiant de la session, dont `path` est le fichier. */
export type Item = { id: string; title: string; path?: string }
export type View = {
  lang: Lang
  source: Source
  items: Item[]
  picked: string
  query: string
  isBusy: boolean
  /** Ouvert par le bouton « Partager » : le partage est mis en avant. */
  isSharing: boolean
  note: string
  tone: 'info' | 'ok' | 'error'
  /** Dernier fichier exporté, pour « Ouvrir le dossier ». */
  file: string
}

declare module 'claude-code' {
  interface PluginState {
    'reprise-ia': { view: Shaped<View> }
  }
}
