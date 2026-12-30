import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Item, Lang, Source, View } from '../types'
import { LANGS, words } from './langue'
import { maskSecrets } from './secrets'
import { exportSession, listSessions } from './session'

const PANE = 'relay'
const SITES = {
  chatgpt: { name: 'ChatGPT', home: 'https://chatgpt.com/', link: /^https:\/\/chatgpt\.com\/(g\/[\w-]+\/)?c\/[\w-]+$/ },
  gemini: { name: 'Gemini', home: 'https://gemini.google.com/app', link: /^https:\/\/gemini\.google\.com\/(u\/\d+\/)?app\/\w+$/ },
  claude: { name: 'Claude', home: 'https://claude.ai/recents', link: /^https:\/\/claude\.ai\/chat\/[\w-]+$/ },
}
// shortcut: le premier trouvé est utilisé ; ajouter un choix si l'extension est dans un autre navigateur.
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
const FILE = /^(chatgpt|gemini|claude)-[\p{L}\p{N} ._()-]+\.(md|txt)$/u
const START: View = { lang: 'fr', source: 'chatgpt', items: [], picked: '', query: '', isBusy: false, isSharing: false, note: '', tone: 'info', file: '' }
const view = atom({ plugin: 'relay', key: 'view' } as const, START, { shape: 'view-4' })

const ACCENT = '#14b8a6'
const SHOWN = 30
const TABS: { id: Source; label?: string; color: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT', color: '#10a37f' },
  { id: 'gemini', label: 'Gemini', color: '#4f7cff' },
  { id: 'claude', label: 'Claude', color: '#d97757' },
  { id: 'fichiers', color: '#f59e0b' },
]
// Comme dans l'app Claude : un seul onglet, puis discussions ou sessions de code.
const CLAUDE: { id: Source; label: string }[] = [
  { id: 'claude', label: 'Chat' },
  { id: 'claude-code', label: '</> Code' },
]
// Même dessin que extension/icons.
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="40" height="40"><rect width="64" height="64" rx="15" fill="#0f2a2e"/><path d="M42.3 19.7A16 16 0 1 1 21.7 19.7" fill="none" stroke="#5eead4" stroke-width="5.5" stroke-linecap="round"/><path d="M29.4 13.3 26.9 25.9 16.6 13.6Z" fill="#5eead4"/><circle cx="32" cy="32" r="6" fill="#fff"/></svg>'
// Recherche sans accents ni majuscules.
type Action = 'importer' | 'exporter' | 'partager'
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const set = ($: EngineInterface, change: Partial<View>) => update($, view, v => ({ ...v, ...change }))
const fail = ($: EngineInterface, e: unknown) => set($, { isBusy: false, tone: 'error', note: `${reason(e)}.` })
const say = async ($: EngineInterface) => words((await read($, view)).lang)
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e))

async function homeDir($: EngineInterface) {
  return ((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '').replace(/\\/g, '/')
}

const downloads = async ($: EngineInterface) => `${await homeDir($)}/Downloads`

const isWindows = async ($: EngineInterface) => (await $.env.get('OS')) === 'Windows_NT'

async function newestFiles($: EngineInterface) {
  const files = (await $.fs.list(await downloads($))).filter(f => f.kind === 'file' && FILE.test(f.name) && !f.name.endsWith('.fiche.md'))
  return files.sort((a, b) => b.mtimeMs - a.mtimeMs)
}

async function openCommand($: EngineInterface, link: string) {
  if (!(await isWindows($))) return ['open', '-g', '-a', 'Google Chrome', link]
  for (const path of BROWSERS) {
    // Lancé par le service WMI de Windows, le navigateur prend rarement le focus (« start » le prend à chaque fois).
    const command = `"${path.replace(/\//g, '\\')}" ${link}`
    const create = `(Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${command}' }).ReturnValue`
    if (await $.fs.exists(path)) return ['powershell', '-NoProfile', '-NonInteractive', '-Command', `exit ${create}`]
  }
  throw new Error((await say($))('Chrome, Brave ou Edge introuvable', 'Chrome, Brave or Edge not found', 'No se encuentra Chrome, Brave ni Edge'))
}

// Ouvre le navigateur, où l'extension fait le travail, puis attend son fichier dans Téléchargements. Aucun token.
async function runInBrowser($: EngineInterface, job: 'liste' | 'export', url: string, found: (id: number) => Promise<boolean>) {
  const id = await $.clock.now()
  const { lang } = await read($, view)
  const t = words(lang)
  const link = `${url}#reprise-${job}-${id}-${lang}`
  const answer = `${await downloads($)}/reprise-${id}.json`
  const command = await openCommand($, link)
  await set($, { isBusy: true, tone: 'info', file: '', note: job === 'liste' ? t('Je récupère tes discussions', 'Getting your conversations', 'Obteniendo tus conversaciones') : t('Je lis la discussion', 'Reading the conversation', 'Leyendo la conversación') })
  const { exitCode } = await $.process.run(command)
  if (exitCode !== 0) throw new Error(t('le navigateur ne s’est pas ouvert', 'the browser did not open', 'el navegador no se abrió'))

  let isChecking = false
  const check = async () => {
    if (await $.fs.exists(answer)) {
      const { erreur, discussions } = JSON.parse(await $.fs.read(answer))
      await $.fs.remove(answer)
      if (erreur) throw new Error(String(erreur))
      // La liste vient d'une page web : on ne garde que de vraies adresses de discussion.
      const items: Item[] = (Array.isArray(discussions) ? discussions : [])
        .filter(d => Object.values(SITES).some(s => s.link.test(d?.url)))
        .map(d => ({ id: d.url, title: String(d.titre).replace(/\p{C}/gu, '') || t('Sans titre', 'Untitled', 'Sin título') }))
      await set($, { items, picked: '', query: '', isBusy: false, tone: 'ok', note: t(`${items.length} discussions trouvées.`, `${items.length} conversations found.`, `${items.length} conversaciones encontradas.`) })
      return true
    }
    if (await found(id)) return true
    if ((await $.clock.now()) - id > 300_000) {
      throw new Error(t(
        "pas de réponse du navigateur. Vérifie que l'extension Relay est installée (tape /relay:relay installer) et à jour, que tu es connecté et que les téléchargements vont dans « Téléchargements »",
        'no answer from the browser. Check that the Relay extension is installed (type /relay:relay install) and up to date, that you are signed in, and that downloads go to your Downloads folder',
        'el navegador no responde. Comprueba que la extensión Relay está instalada (escribe /relay:relay instalar) y actualizada, que has iniciado sesión y que las descargas van a la carpeta Descargas',
      ))
    }
    return false
  }
  const timer = $.clock.every(1000, () => {
    if (isChecking) return
    isChecking = true
    check()
      .catch(async e => {
        await fail($, e)
        return true
      })
      .then(isDone => {
        if (isDone) timer.cancel()
        isChecking = false
      })
  })
}

async function finish($: EngineInterface, action: Action, name: string) {
  const { lang } = await read($, view)
  const t = words(lang)
  const path = `${await downloads($)}/${name}`
  if (action === 'importer') {
    await set($, { isBusy: false, tone: 'ok', note: t('Importée. Claude la reprend dans la discussion.', 'Imported. Claude is picking it up in the chat.', 'Importada. Claude la retoma en el chat.') })
    await $.command.run({ command: 'relay:reprendre', args: lang === 'fr' ? path : `${path} (${t('', 'answer in English', 'responde en español')})` })
    return
  }
  const head = await $.fs.read(path)
  const list = head.match(/^avertissements: (\[.*\])$/m)?.[1]
  const warnings = list && (JSON.parse(list) as string[]).join(' ')
  await set($, { isBusy: false, tone: 'ok', file: name, note: t('Fichier prêt dans Téléchargements. Relis-le avant de l’envoyer.', 'File ready in Downloads. Read it before sending it.', 'Archivo listo en Descargas. Revísalo antes de enviarlo.') + (warnings ? ` ${t('À savoir :', 'Please note:', 'Ten en cuenta:')} ${warnings}` : '') })
  if (action === 'partager') {
    // Sans attendre : la fenêtre reste ouverte plusieurs minutes, un clic doit répondre en 10 secondes.
    void guard($, share($, name))
    return
  }
  $.ui.toast(t('Relay : ton fichier est prêt.', 'Relay: your file is ready.', 'Relay: tu archivo está listo.'))
}

// La fiche déjà créée par /reprendre pour cette discussion, même depuis un autre export.
async function findBrief($: EngineInterface, url: string) {
  const dir = await downloads($)
  const names = (await $.fs.list(dir)).sort((a, b) => b.mtimeMs - a.mtimeMs).map(f => f.name)
  for (const name of names.filter(n => n.endsWith('.fiche.md'))) {
    const base = name.slice(0, -'.fiche.md'.length)
    const text = await $.fs.read(`${dir}/${name}`)
    const covered = text.match(/^Couvre : messages 1 à (\d+)/m)?.[1]
    if (covered && text.includes(`\nSource : ${url}\n`)) return { count: covered, text }
    const from = names.find(n => n === `${base}.md` || n === `${base}.txt`)
    if (!from) continue
    const head = await $.fs.read(`${dir}/${from}`, { length: 4000 })
    const count = covered ?? head.match(/^messages: (\d+)$/m)?.[1]
    if (count && head.includes(`\nurl: ${url}\n`)) return { count, text }
  }
}

// Copie à envoyer, fiche en tête. En .txt : Windows ne connaît pas le type des .md, et un .txt s'ouvre sur tous les téléphones.
async function prepare($: EngineInterface, name: string) {
  const t = await say($)
  let text = await $.fs.read(`${await downloads($)}/${name}`)
  let hasBrief = /\n#+ *\**Fiche de reprise/.test(text)
  const brief = hasBrief ? undefined : await findBrief($, text.match(/^url: (.+)$/m)?.[1] ?? '')
  if (brief) {
    // Le premier « --- » seul après le début ferme l'en-tête.
    text = text.replace('\n---\n', () => `\nfiche: messages 1 à ${brief.count}\n---\n\n${brief.text.trim()}\n`)
    hasBrief = true
  }
  const temp = (await $.env.get('TEMP')) ?? (await $.env.get('TMPDIR')) ?? '/tmp'
  const path = `${temp.replace(/\\/g, '/').replace(/\/$/, '')}/reprise-ia/${name.replace(/( \(\d+\))?\.(md|txt)$/, '')}.txt`
  // La copie envoyée est toujours masquée, même si l'export d'origine ne l'est pas.
  const masked = maskSecrets(text)
  await $.fs.write(path, masked.text)
  const hidden = masked.count ? t(` ${masked.count} secret(s) possible(s) masqué(s) dans la copie envoyée.`, ` ${masked.count} possible secret(s) hidden in the copy you send.`, ` ${masked.count} posible(s) secreto(s) oculto(s) en la copia que envías.`) : ''
  await set($, { note: (hasBrief
    ? t('Fichier prêt, avec sa fiche : ton destinataire peut reprendre sans tout relire. Relis-le avant de l’envoyer.',
      'File ready, with its summary: the other person can continue without rereading everything. Read it before sending it.',
      'Archivo listo, con su ficha: la otra persona puede continuar sin releerlo todo. Revísalo antes de enviarlo.')
    : t('Fichier prêt, mais sans fiche. Pour en ajouter une, importe d’abord la discussion dans Claude, puis partage à nouveau.',
      'File ready, but without a summary. To add one, first import the conversation into Claude, then share again.',
      'Archivo listo, pero sin ficha. Para añadir una, importa primero la conversación en Claude y vuelve a compartir.')) + hidden })
  return path
}

// Fenêtre « Partager » de Windows, fichier joint : l'utilisateur y choisit l'application et le destinataire.
async function share($: EngineInterface, name: string) {
  const path = await prepare($, name)
  if (!(await isWindows($))) return reveal($, path)
  const { lang } = await read($, view)
  const script = `${$.plugin.root}/hooks/partage.ps1`
  const { exitCode } = await $.process.run(
    ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Lang', lang, '-Path', path],
    { timeoutMs: 600_000 },
  )
  if (exitCode !== 0) throw new Error(words(lang)(`la fenêtre de partage ne s’est pas ouverte. Le fichier est dans Téléchargements : ${name}`, `the share window did not open. The file is in Downloads: ${name}`, `la ventana para compartir no se abrió. El archivo está en Descargas: ${name}`))
}

async function reveal($: EngineInterface, path: string) {
  if (!(await isWindows($))) return void (await $.process.run(['open', '-R', path]))
  // Claude Code lance ses programmes cachés, et la fenêtre de l'Explorateur le serait aussi : le « 1 » de Run la rend visible.
  const target = path.replace(/\//g, '\\').replace(/'/g, "''")
  await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', `(New-Object -ComObject WScript.Shell).Run('explorer.exe /select, "${target}"', 1)`])
}

async function act($: EngineInterface, action: Action) {
  const { lang, source, items, picked, isBusy } = await read($, view)
  const t = words(lang)
  if (isBusy || !picked) return
  if (source === 'fichiers') return finish($, action, picked)
  if (source === 'claude-code') {
    const item = items.find(i => i.id === picked)
    if (!item?.path) return
    await set($, { isBusy: true, tone: 'info', file: '', note: t('Je lis la session', 'Reading the session', 'Leyendo la sesión') })
    // Sans attendre : une longue session peut dépasser les 10 secondes accordées à un clic.
    void guard($, downloads($).then(dir => exportSession($, item, dir, t)).then(name => finish($, action, name)))
    return
  }
  await runInBrowser($, 'export', picked, async startedAt => {
    for (const file of await newestFiles($)) {
      if (file.mtimeMs < startedAt - 2000) return false
      const text = await $.fs.read(`${await downloads($)}/${file.name}`)
      if (!text.includes(`\nurl: ${picked}\n`)) continue
      await finish($, action, file.name)
      return true
    }
    return false
  })
}

async function choose($: EngineInterface, source: Source) {
  const items =
    source === 'fichiers' ? (await newestFiles($)).map(f => ({ id: f.name, title: f.name }))
    : source === 'claude-code' ? await listSessions($, await homeDir($), await say($))
    : []
  await set($, { source, items, picked: '', query: '', file: '', tone: 'info', note: '' })
}

async function setLang($: EngineInterface, lang: Lang) {
  await $.store.set('lang', lang)
  await set($, { lang, note: '', file: '' })
}

const guard = ($: EngineInterface, work: Promise<unknown>) =>
  work.catch(e => fail($, e))

const toggle = async ($: EngineInterface) => {
  const isOpen = (await $.ui.panes()).some(p => p.id === PANE)
  await set($, { isSharing: false })
  await (isOpen ? $.ui.close({ id: PANE }) : $.ui.open({ id: PANE, title: 'Relay' }))
  return isOpen
}

const openShare = async ($: EngineInterface) => {
  await set($, { isSharing: true })
  await $.ui.open({ id: PANE, title: 'Relay' })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const saved = await $.store.get('lang')
    const lang = LANGS.find(l => l.id === saved)?.id ?? 'fr'
    const t = words(lang)
    await $.command.register({ name: 'relay-panel', description: t('Ouvre ou cache le panneau Relay', 'Open or hide the Relay panel', 'Abre u oculta el panel Relay') })
    await set($, { lang, isBusy: false, note: '', file: '' }) // une attente ne survit pas à un rechargement
    return next(e)
  })

  on('command.run', { command: 'relay-panel' }, async $ => {
    const t = await say($)
    return { text: (await toggle($)) ? t('Panneau caché.', 'Panel hidden.', 'Panel oculto.') : t('Panneau ouvert.', 'Panel open.', 'Panel abierto.') }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const { lang, isBusy, note } = await read($, view)
    const t = words(lang)
    return (
      <Box gap="sm" alignItems="center">
        <Button key="toggle" label="⟲ Relay" onPress={() => toggle($)} />
        <Button key="share-open" label={t('↗ Partager', '↗ Share', '↗ Compartir')} onPress={() => openShare($)} />
        {isBusy && <Text size="caption" color={ACCENT}>{note} {t('en arrière-plan…', 'in the background…', 'en segundo plano…')}</Text>}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Button, Input, Progress, Text } = table
    const { lang, source, items, picked, query, isBusy, isSharing, note, tone, file } = await read($, view)
    const t = words(lang)
    const hint = (id: Source) => id === 'claude' ? t('Discussions de claude.ai', 'claude.ai conversations', 'Conversaciones de claude.ai') : t('Sessions Claude Code de ce PC', 'Claude Code sessions on this PC', 'Sesiones de Claude Code en este PC')
    const tabId = source === 'claude-code' ? 'claude' : source
    const site = source === 'fichiers' || source === 'claude-code' ? undefined : SITES[source]
    const load = () => {
      if (site) return guard($, runInBrowser($, 'liste', site.home, async () => false))
      return guard($, choose($, source))
    }
    const matches = items.filter(i => plain(i.title).includes(plain(query)))

    return (
      <Box flexDirection="column" gap="lg" padding="md">
        <Box gap="md" alignItems="center">
          {'Svg' in table && <table.Svg source={LOGO} alt="" width={40} height={40} />}
          <Box flexDirection="column">
            <Text size="title" weight="semibold">{isSharing ? t('Partager une discussion', 'Share a conversation', 'Compartir una conversación') : 'Relay'}</Text>
            <Text size="footnote" dimColor>{isSharing ? t('Choisis l’IA, la discussion, puis WhatsApp, mail…', 'Pick the AI, the conversation, then WhatsApp, email…', 'Elige la IA, la conversación y luego WhatsApp, correo…') : t('Continue ici ce que tu as commencé ailleurs.', 'Continue here what you started elsewhere.', 'Continúa aquí lo que empezaste en otro sitio.')}</Text>
          </Box>
        </Box>

        <Box gap="xs">
          {LANGS.map(({ id, name }) => (
            <Button key={`lang-${id}`} label={name} plain onPress={() => {
              if (!isBusy) return guard($, setLang($, id))
            }}>
              <Box paddingX="sm" paddingY="xs" borderStyle="round" borderColor={id === lang ? ACCENT : 'transparent'}>
                <Text size="footnote" weight={id === lang ? 'semibold' : 'regular'} dimColor={id !== lang}>{name}</Text>
              </Box>
            </Button>
          ))}
        </Box>

        <Box gap="sm" flexWrap="wrap">
          {TABS.map(({ label = t('Fichiers', 'Files', 'Archivos'), ...tab }) => (
            <Button
              key={`tab-${tab.id}`}
              label={label}
              plain
              onPress={() => {
                if (!isBusy) return guard($, choose($, tab.id))
              }}
            >
              <Box
                gap="sm"
                alignItems="center"
                paddingX="md"
                paddingY="sm"
                borderStyle="round"
                borderColor={tab.id === tabId ? tab.color : 'promptBorder'}
              >
                <Text color={tab.color}>●</Text>
                <Text weight={tab.id === tabId ? 'semibold' : 'regular'} dimColor={tab.id !== tabId}>{label}</Text>
              </Box>
            </Button>
          ))}
        </Box>

        {tabId === 'claude' && (
          <Box gap="sm" alignItems="center" flexWrap="wrap">
            <Box gap="xs" padding="xs" borderStyle="round" borderColor="promptBorder">
              {CLAUDE.map(mode => (
                <Button
                  key={`tab-${mode.id === 'claude' ? 'claude-chat' : mode.id}`}
                  label={hint(mode.id)}
                  plain
                  onPress={() => {
                    if (!isBusy) return guard($, choose($, mode.id))
                  }}
                >
                  <Box paddingX="md" paddingY="xs" borderStyle="round" borderColor={mode.id === source ? '#d97757' : 'transparent'}>
                    <Text weight={mode.id === source ? 'semibold' : 'regular'} dimColor={mode.id !== source}>{mode.label}</Text>
                  </Box>
                </Button>
              ))}
            </Box>
            <Text size="footnote" dimColor>{hint(source)}</Text>
            {source === 'claude-code' && <Button key="handoff" label={t('Continuer cette session dans une autre IA', 'Continue this session in another AI', 'Continuar esta sesión en otra IA')} onPress={() => guard($, $.command.run({ command: 'relay:reprendre', args: t('vers une autre IA', 'to another AI (answer in English)', 'a otra IA (responde en español)') }))} />}
          </Box>
        )}

        {isBusy && (
          <Box flexDirection="column" gap="sm" padding="md" borderStyle="round" borderColor={ACCENT}>
            <Progress label={note} color={ACCENT} />
            <Text size="footnote" dimColor>{t('En arrière-plan : tu peux continuer à travailler.', 'In the background: you can keep working.', 'En segundo plano: puedes seguir trabajando.')}</Text>
          </Box>
        )}

        {!isBusy && note !== '' && (
          <Box flexDirection="column" gap="sm" padding="md" borderStyle="round" borderColor={tone === 'error' ? 'error' : 'success'}>
            <Text key="note" color={tone === 'error' ? 'error' : 'success'} weight="semibold">{tone === 'error' ? t('Ça n’a pas marché', 'It didn’t work', 'No ha funcionado') : t('C’est fait', 'Done', 'Hecho')}</Text>
            <Text size="footnote">{note}</Text>
            {file !== '' && <Button key="reveal" label={t('Ouvrir le dossier', 'Open the folder', 'Abrir la carpeta')} onPress={() => guard($, downloads($).then(dir => reveal($, `${dir}/${file}`)))} />}
          </Box>
        )}

        {items.length === 0 && !isBusy && (
          <Box flexDirection="column" gap="md" padding="lg" alignItems="center" borderStyle="round" borderColor="promptBorder">
            <Text weight="semibold">{site ? t(`Tes discussions ${site.name}`, `Your ${site.name} conversations`, `Tus conversaciones de ${site.name}`) : source === 'claude-code' ? t('Aucune session sur ce PC', 'No session on this PC', 'Ninguna sesión en este PC') : t('Aucun fichier pour l’instant', 'No files yet', 'Aún no hay archivos')}</Text>
            <Text size="footnote" dimColor>
              {site ? t('Charge la liste, puis choisis une discussion. Cela ne consomme aucun token.', 'Load the list, then pick a conversation. This uses no tokens.', 'Carga la lista y elige una conversación. No consume tokens.')
                : source === 'claude-code' ? t('Les sessions du cloud ne sont pas enregistrées ici.', 'Cloud sessions are not saved here.', 'Las sesiones de la nube no se guardan aquí.')
                : t('Place un fichier chatgpt-….md, gemini-….md ou claude-….md dans Téléchargements.', 'Put a chatgpt-….md, gemini-….md or claude-….md file in Downloads.', 'Pon un archivo chatgpt-….md, gemini-….md o claude-….md en Descargas.')}
            </Text>
            <Button key="load" variant="primary" label={site ? t('Charger mes discussions', 'Load my conversations', 'Cargar mis conversaciones') : t('Chercher à nouveau', 'Search again', 'Buscar de nuevo')} onPress={load} />
          </Box>
        )}

        {items.length > 0 && (
          <Box flexDirection="column" gap="sm">
            <Box gap="sm" alignItems="center" justifyContent="space-between">
              <Input key="search" placeholder={t(`Rechercher parmi ${items.length}`, `Search ${items.length} items`, `Buscar entre ${items.length}`)} value={query} onInput={value => void set($, { query: value })} onSubmit={value => void set($, { query: value })} />
              {!isBusy && <Button key="load" label={t('Actualiser', 'Refresh', 'Actualizar')} dimColor onPress={load} />}
            </Box>
            {picked === '' && <Text size="footnote" dimColor>{t('Clique sur une discussion pour l’importer, la partager ou l’exporter.', 'Click a conversation to import, share or export it.', 'Haz clic en una conversación para importarla, compartirla o exportarla.')}</Text>}
            {matches.length === 0 && <Text dimColor>{t('Aucun titre ne correspond.', 'No matching title.', 'Ningún título coincide.')}</Text>}
            {matches.slice(0, SHOWN).map(item => (
              <Box flexDirection="column" gap="sm" padding="sm" borderStyle="round" borderColor={item.id === picked ? ACCENT : 'promptBorder'}>
                <Button key={item.id} label={item.title} plain onPress={() => set($, { picked: item.id === picked ? '' : item.id })}>
                  <Box>
                    <Text weight={item.id === picked ? 'semibold' : 'regular'} wrap="truncate-end">{item.title}</Text>
                  </Box>
                </Button>
                {item.id === picked && !isBusy && (
                  <Box gap="sm" flexWrap="wrap">
                    <Button key="import" variant={isSharing ? undefined : 'primary'} label={t('Importer dans Claude', 'Import into Claude', 'Importar en Claude')} onPress={() => guard($, act($, 'importer'))} />
                    <Button key="share" variant={isSharing ? 'primary' : undefined} label={t('Partager…', 'Share…', 'Compartir…')} onPress={() => guard($, act($, 'partager'))} />
                    <Button key="export" label={t('Exporter le fichier', 'Export the file', 'Exportar el archivo')} onPress={() => guard($, act($, 'exporter'))} />
                  </Box>
                )}
              </Box>
            ))}
            {matches.length > SHOWN && <Text size="footnote" dimColor>{t(`Et ${matches.length - SHOWN} autres : précise ta recherche.`, `And ${matches.length - SHOWN} more: refine your search.`, `Y ${matches.length - SHOWN} más: precisa tu búsqueda.`)}</Text>}
          </Box>
        )}
      </Box>
    )
  })
}
