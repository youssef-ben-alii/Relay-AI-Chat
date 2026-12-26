// Sessions Claude Code enregistrées sur ce PC : un fichier .jsonl par session, une ligne JSON par événement.
import type { EngineInterface } from 'claude-code'

import type { Item } from '../types'
import type { Words } from './langue'
import { maskSecrets } from './secrets'

export type Message = { role: 'U' | 'A'; text: string }

const TAIL = 128 * 1024
const WINDOW = 3 * 1024 * 1024
const IMAGE = '[image non exportée]'

// Le message écrit par l'utilisateur ou par Claude. Rien pour les commandes, leurs résultats, les réflexions et les notes du système.
export function readLine(line: string): Message | undefined {
  if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) return
  let row
  try {
    row = JSON.parse(line)
  } catch {
    return // dernière ligne en cours d'écriture
  }
  if (row.isSidechain || row.isMeta || row.isCompactSummary || row.isApiErrorMessage) return
  const content = row.message?.content
  const blocks: any[] = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []
  const text = blocks.map(b => (b.type === 'text' ? b.text : b.type === 'image' ? IMAGE : '')).filter(Boolean).join('\n\n')
  if (row.type === 'assistant') return text.trim() ? { role: 'A', text: text.trim() } : undefined
  if (row.type !== 'user' || (row.origin?.kind ?? 'human') !== 'human') return
  const command = text.match(/<command-name>(.*?)<\/command-name>/)?.[1]
  const args = text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] ?? ''
  const own = command
    ? `${command} ${args}`
    : text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/<\/?pasted_content[^>]*>/g, '')
  if (!own.trim() || /^\s*(<local-command-|<task-notification>|\[Request interrupted)/.test(own)) return
  return { role: 'U', text: own.trim() }
}

// Sessions les plus récentes d'abord, sans lire leur contenu : le titre est répété vers la fin du fichier.
export async function listSessions($: EngineInterface, home: string, t: Words): Promise<Item[]> {
  const root = `${home}/.claude/projects`
  const current = await $.session.id()
  const files: { path: string; id: string; size: number; mtimeMs: number }[] = []
  for (const dir of await $.fs.list(root)) {
    if (dir.kind !== 'dir') continue
    for (const f of await $.fs.list(`${root}/${dir.name}`).catch(() => [])) {
      if (/^[\w-]+\.jsonl$/.test(f.name)) files.push({ path: `${root}/${dir.name}/${f.name}`, id: f.name.slice(0, -6), size: f.size, mtimeMs: f.mtimeMs })
    }
  }
  const items: Item[] = []
  // shortcut: les 60 sessions les plus récentes, à augmenter si les plus anciennes manquent.
  for (const { path, id, size } of files.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 60)) {
    const tail = await $.fs.read(path, { offset: Math.max(0, size - TAIL), length: TAIL }).catch(() => '')
    const last = (key: string) => [...tail.matchAll(new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)+")`, 'g'))].at(-1)?.[1]
    const found = last('customTitle') ?? last('aiTitle') ?? last('lastPrompt')
    if (!found) continue // session sans échange, par exemple une seule commande
    const title = String(JSON.parse(found)).replace(/\s+/g, ' ').replace(/\p{C}/gu, '').slice(0, 100)
    items.push({ id, title: id === current ? `${title} (${t('cette session', 'this session', 'esta sesión')})` : title, path })
  }
  return items
}

// shortcut: suit l'ordre du fichier, donc garde aussi les messages annulés par un retour en arrière.
export async function readSession($: EngineInterface, path: string, t: Words) {
  const messages: Message[] = []
  const { size } = await $.fs.stat(path)
  for (let offset = 0; offset < size; ) {
    const text = await $.fs.read(path, { offset, length: WINDOW })
    const end = text.lastIndexOf('\n') + 1
    const isLast = offset + WINDOW >= size
    for (const line of (isLast ? text : text.slice(0, end)).split('\n')) {
      const message = readLine(line)
      const previous = messages.at(-1)
      if (!message) continue
      if (message.role === 'A' && previous?.role === 'A') previous.text += `\n\n${message.text}`
      else messages.push(message)
    }
    if (isLast) break
    if (!end) throw new Error(t('session illisible : une ligne est trop longue', 'unreadable session: a line is too long', 'sesión ilegible: una línea es demasiado larga'))
    offset += new TextEncoder().encode(text.slice(0, end)).length
  }
  return messages
}

// Masque les secrets par morceaux : $.session.redact accepte 100 000 caractères au plus.
async function mask($: EngineInterface, text: string) {
  let masked = ''
  for (let rest = text; rest; ) {
    const cut = rest.length <= 90_000 ? rest.length : rest.lastIndexOf('\n', 90_000) + 1 || 90_000
    masked += await $.session.redact(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  return maskSecrets(masked).text
}

export async function exportSession($: EngineInterface, { id, title, path }: Item, dir: string, t: Words) {
  const messages = await readSession($, path!, t)
  if (!messages.length) throw new Error(t('cette session ne contient aucun message', 'this session has no messages', 'esta sesión no contiene mensajes'))
  let hidden = 0
  for (const m of messages) {
    const text = await mask($, m.text)
    if (text !== m.text) hidden++
    m.text = text.replace(/^(?==== [UA] \d+ ===$)/gm, ' ') // un export collé dans la session ne doit pas passer pour ses messages
  }
  const images = messages.reduce((n, m) => n + m.text.split(IMAGE).length - 1, 0)
  const warnings = [t('Les commandes exécutées, leurs résultats et le contenu des fichiers ne sont pas inclus.', 'Commands, their results and file contents are not included.', 'No se incluyen los comandos, sus resultados ni el contenido de los archivos.')]
  if (images) warnings.push(t(`${images} image(s) non exportée(s).`, `${images} image(s) not exported.`, `${images} imagen(es) no exportada(s).`))
  if (hidden) warnings.push(t(`Secrets possibles masqués dans ${hidden} message(s).`, `Possible secrets hidden in ${hidden} message(s).`, `Posibles secretos ocultos en ${hidden} mensaje(s).`))
  const now = new Date(await $.clock.now()).toISOString()
  const name = title.replace(/ \((cette session|this session|esta sesión)\)$/, '')
  const markdown = ['---', 'source: Claude Code', `titre: ${JSON.stringify(name)}`, `url: claude-code:${id}`, `exporté: ${now}`, `messages: ${messages.length}`,
    `avertissements: ${JSON.stringify(warnings)}`, '---', ...messages.map((m, i) => `\n=== ${m.role} ${i + 1} ===\n${m.text}`), ''].join('\n')

  const slug = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase() || 'session'
  const base = `claude-code-${slug}-${now.slice(0, 10)}`
  // Ne remplace jamais un export : sa fiche ne correspondrait plus.
  let file = `${base}.md`
  for (let n = 1; await $.fs.exists(`${dir}/${file}`); n++) file = `${base} (${n}).md`
  await $.fs.write(`${dir}/${file}`, markdown)
  return file
}
