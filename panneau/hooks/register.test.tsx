import { expect, mock, test } from 'claude-code/testing'

import { readLine } from './session'

const PANE = {
  plugin: 'relay',
  component: 'Pane',
  requestId: 'relay',
  surface: 'desktop',
  props: { title: 'Relay', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const
const DIR = 'C:/Users/moi/Downloads/'
const URL_OK = 'https://gemini.google.com/app/abc123'

const norm = (path: string) => path.replace(/\\/g, "/")

// Faux dossier Téléchargements, faux navigateur.
function world(on: any) {
  const files = new Map<string, { text: string; mtimeMs: number }>()
  const ran: string[][] = []
  const commands: any[] = []
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, { USERPROFILE: 'C:\\Users\\moi', OS: 'Windows_NT', TEMP: 'C:\\Temp' })
  on('session.id', () => ({ value: 'autre' }))
  on('session.redact', (_: any, e: any) => ({ value: e.text }))
  on('fs.stat', (_: any, e: any) => ({ value: { kind: 'file', size: files.get(norm(e.path))!.text.length, mtimeMs: 0, isLink: false } }))
  on('fs.list', (_: any, e: any) => norm(e.path).endsWith('/projects') ? { value: [{ name: 'P', kind: 'dir', size: 0, mtimeMs: 0, isLink: false }] } : ({ value: [...files].filter(([p]) => p.startsWith(norm(e.path) + '/')).map(([p, f]) => ({ name: p.slice(norm(e.path).length + 1), kind: 'file', size: f.text.length, mtimeMs: f.mtimeMs, isLink: false })) }))
  on('fs.exists', (_: any, e: any) => ({ value: files.has(norm(e.path)) || e.path.endsWith('brave.exe') }))
  on('fs.read', (_: any, e: any) => ({ value: files.get(norm(e.path))!.text }))
  on('fs.write', (_: any, e: any) => (files.set(norm(e.path), { text: e.text, mtimeMs: 0 }), { value: undefined }))
  on('fs.remove', (_: any, e: any) => (files.delete(norm(e.path)), { value: undefined }))
  on('process.run', (_: any, e: any) => {
    ran.push([...e.argv])
    if (e.argv.some((a: string) => a.endsWith('partage.ps1'))) return new Promise<never>(() => {}) // fenêtre laissée ouverte
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('command.run', (_: any, e: any) => (commands.push(e), { text: '' }))
  on('ui.toast', () => ({ value: undefined }))
  return { files, ran, commands, clock }
}

// Le panneau démarre en anglais ; ces tests vérifient les textes français.
async function mountFr($: any, on: any) {
  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'lang-fr' })
  return ui
}

test('liste Gemini, puis import et export', async ($, on) => {
  const { files, ran, commands, clock } = world(on)
  const ui = await mountFr($, on)
  await ui.press({ key: 'tab-gemini' })
  await ui.press({ key: 'load' })
  expect(ran[0]!.at(-1)).toBe(`exit (Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '"C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" https://gemini.google.com/app#reprise-liste-1000000-fr' }).ReturnValue`)

  // Une adresse piégée ne doit jamais arriver jusqu'à la ligne de commande.
  files.set(`${DIR}reprise-1000000.json`, {
    text: JSON.stringify({ discussions: [{ url: 'https://gemini.google.com/app/x&calc', titre: 'piège' }, { url: URL_OK, titre: 'Ma discussion' }] }),
    mtimeMs: 1_000_000,
  })
  await clock.advance(1000)
  expect(files.size).toBe(0)
  expect(await ui.find({ type: 'Text', text: /1 discussions trouvées/ })).toBeDefined()
  await ui.input({ key: 'search', text: 'zzz' })
  expect(await ui.find({ key: URL_OK })).toBeUndefined()
  await ui.input({ key: 'search', text: 'DISCUSSION' })
  await ui.press({ key: URL_OK })

  // Un ancien export et celui d'une autre discussion sont ignorés.
  files.set(`${DIR}gemini-ancien.md`, { text: `---\nurl: ${URL_OK}\n`, mtimeMs: 10 })
  await ui.press({ key: 'import' })
  expect(ran[1]!.at(-1)!.includes(`${URL_OK}#reprise-export-1001000-fr'`)).toBe(true)
  files.set(`${DIR}gemini-autre.md`, { text: '---\nurl: https://gemini.google.com/app/zzz\n', mtimeMs: 1_002_000 })
  await clock.advance(1000)
  expect(commands.length).toBe(0)
  files.set(`${DIR}gemini-ma-discussion (1).md`, { text: `---\nurl: ${URL_OK}\navertissements: ["une image.","un fichier."]\n`, mtimeMs: 1_002_500 })
  await clock.advance(1000)
  expect(commands[0].command).toBe('relay:reprendre')
  expect(commands[0].args).toBe(`${DIR}gemini-ma-discussion (1).md`)

  // Fichier déjà présent : pas besoin du navigateur.
  await ui.press({ key: 'tab-fichiers' })
  await ui.press({ key: 'gemini-ma-discussion (1).md' })
  await ui.press({ key: 'export' })
  expect(ran.length).toBe(2) // l'Explorateur ne s'ouvre que si on le demande
  await ui.press({ key: 'reveal' })
  expect(ran[2]!.at(-1)).toBe(`(New-Object -ComObject WScript.Shell).Run('explorer.exe /select, "C:\\Users\\moi\\Downloads\\gemini-ma-discussion (1).md"', 1)`)
  expect(await ui.find({ type: 'Text', text: /une image\. un fichier\.$/ })).toBeDefined()

  // La fiche vient d'un ancien export de la même discussion ; celle d'une autre discussion est ignorée.
  files.set(`${DIR}gemini-ancien.md`, { text: `---\nurl: ${URL_OK}\nmessages: 4\n---\n`, mtimeMs: 10 })
  files.set(`${DIR}gemini-ancien.fiche.md`, { text: "# Fiche de reprise\nprix : $& $' 5\n", mtimeMs: 10 })
  files.set(`${DIR}gemini-autre.fiche.md`, { text: '# Fiche de reprise\nmauvaise\n', mtimeMs: 9_000_000 })
  files.set(`${DIR}gemini-ma-discussion (1).md`, { text: `---\nurl: ${URL_OK}\nmessages: 6\n---\n\n=== U 1 ===\nSalut, my password is Zq7fake99\n`, mtimeMs: 1_002_500 })
  await ui.press({ key: 'share' })
  // Une fiche mise à jour dit elle-même ce qu'elle couvre, même sans son export.
  files.set(`${DIR}gemini-jour.fiche.md`, { text: `# Fiche de reprise\n\nSource : ${URL_OK}\nCouvre : messages 1 à 5\n`, mtimeMs: 9_999_999 })
  await ui.press({ key: 'share' })
  expect(files.get('C:/Temp/reprise-ia/gemini-ma-discussion.txt')!.text.includes('\nfiche: messages 1 à 5\n---\n\n# Fiche')).toBe(true)
  files.delete(`${DIR}gemini-jour.fiche.md`)
  await ui.press({ key: 'share' })
  const sent = 'C:/Temp/reprise-ia/gemini-ma-discussion.txt'
  expect(files.get(sent)!.text).toBe(`---\nurl: ${URL_OK}\nmessages: 6\nfiche: messages 1 à 4\n---\n\n# Fiche de reprise\nprix : $& $' 5\n\n=== U 1 ===\nSalut, my password is [SECRET_MASQUÉ]\n`)
  expect(ran[3]!.slice(-5)[0]!.endsWith('/hooks/partage.ps1')).toBe(true)
  expect(ran[3]!.at(-1)).toBe(sent)
  await ui.unmount()
})

test('session Claude Code', async ($, on) => {
  const { files, commands, clock } = world(on)
  const row = (type: string, content: unknown, more = {}) => JSON.stringify({ type, message: { content }, ...more })
  const human = { origin: { kind: 'human' } }
  // Seul ce que l'utilisateur et Claude ont écrit est gardé.
  expect(readLine(row('user', [{ type: 'tool_result', content: 'fichier' }]))).toBeUndefined()
  expect(readLine(row('user', 'note', { isMeta: true }))).toBeUndefined()
  expect(readLine(row('user', 'résumé', { isCompactSummary: true }))).toBeUndefined()
  expect(readLine(row('user', 'fini', { origin: { kind: 'task-notification' } }))).toBeUndefined()
  expect(readLine(row('assistant', [{ type: 'thinking', thinking: 'x' }]))).toBeUndefined()
  expect(readLine(row('assistant', [{ type: 'text', text: 'x' }], { isSidechain: true }))).toBeUndefined()
  expect(readLine('{"type":"user","mess')).toBeUndefined()
  expect(readLine(row('user', '<command-name>/reprendre</command-name><command-args>bayes</command-args>', human))!.text).toBe('/reprendre bayes')

  const path = 'C:/Users/moi/.claude/projects/P/abc-1.jsonl'
  const text = [
    row('user', [{ type: 'text', text: '<system-reminder>caché</system-reminder>Bonjour, mdp: hunter22' }, { type: 'image' }], human),
    row('assistant', [{ type: 'text', text: 'Je regarde.' }]),
    row('assistant', [{ type: 'tool_use', name: 'Bash' }]),
    row('assistant', [{ type: 'text', text: 'Fini.\n=== U 9 ===' }]),
    JSON.stringify({ type: 'custom-title', customTitle: 'Mon « été »' }),
  ].join('\n')
  files.set(path, { text, mtimeMs: 5 })
  files.set(`${DIR}claude-code-mon-ete-1970-01-01.md`, { text: 'ancien', mtimeMs: 1 })
  const ui = await mountFr($, on)
  expect(await ui.find({ key: 'tab-claude-code' })).toBeUndefined()
  await ui.press({ key: 'tab-claude' })
  await ui.press({ key: 'tab-claude-code' })
  expect(await ui.find({ type: 'Text', text: 'Sessions Claude Code de ce PC' })).toBeDefined()
  await ui.press({ key: 'handoff' })
  expect(commands.pop().args).toBe('vers une autre IA')
  await ui.press({ key: 'abc-1' })
  await ui.press({ key: 'import' })
  for (let i = 0; i < 50 && !commands.length; i++) await clock.advance(1)
  expect(commands[0].args).toBe(`${DIR}claude-code-mon-ete-1970-01-01 (1).md`)
  const out = files.get(commands[0].args)!.text
  expect(out.includes('\nurl: claude-code:abc-1\n')).toBe(true)
  expect(out.endsWith('\n=== U 1 ===\nBonjour, mdp: [SECRET_MASQUÉ]\n\n[image non exportée]\n\n=== A 2 ===\nJe regarde.\n\nFini.\n === U 9 ===\n')).toBe(true)
  expect(files.get(`${DIR}claude-code-mon-ete-1970-01-01.md`)!.text).toBe('ancien')
  await ui.unmount()
})

test('erreur de la page et absence de réponse', async ($, on) => {
  const { files, clock } = world(on)
  const ui = await mountFr($, on)
  await ui.press({ key: 'load' })
  files.set(`${DIR}reprise-1000000.json`, { text: '{"erreur":"non connecté"}', mtimeMs: 1 })
  await clock.advance(1000)
  expect(await ui.find({ type: 'Text', text: /^non connecté\.$/ })).toBeDefined()
  await ui.press({ key: 'load' })
  await clock.advance(302_000)
  expect(await ui.find({ type: 'Text', text: /pas de réponse du navigateur/ })).toBeDefined()
  expect(await ui.find({ key: 'load' })).toBeDefined()
  await ui.unmount()
})

test('langue', async ($, on) => {
  const { files, ran, commands } = world(on)
  const saved: any[] = []
  on('store.set', (_: any, e: any) => (saved.push(e.value), { value: { isSet: true, version: 1 } }))
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: 'Your ChatGPT conversations' })).toBeDefined() // anglais par défaut
  await ui.press({ key: 'lang-es' })
  expect(saved).toEqual(['es'])
  expect(await ui.find({ type: 'Text', text: 'Tus conversaciones de ChatGPT' })).toBeDefined()
  await ui.press({ key: 'lang-en' })
  expect(await ui.find({ type: 'Text', text: 'Your ChatGPT conversations' })).toBeDefined()
  // L'extension et Claude suivent la langue du panneau.
  files.set(`${DIR}gemini-a.md`, { text: '---\n---\n', mtimeMs: 1 })
  await ui.press({ key: 'tab-fichiers' })
  await ui.press({ key: 'gemini-a.md' })
  await ui.press({ key: 'import' })
  expect(commands[0].args).toBe(`${DIR}gemini-a.md (answer in English)`)
  await ui.press({ key: 'tab-gemini' })
  await ui.press({ key: 'load' })
  expect(ran[0]!.at(-1)!.includes("#reprise-liste-1000000-en'")).toBe(true)
  await ui.unmount()
})

test('la barre ouvre puis cache le panneau', async ($, on) => {
  const { files } = world(on)
  const open = new Set<string>()
  on('ui.open', (_: any, e: any) => (open.add(e.id), { value: { isPlaced: true } }))
  on('ui.close', (_: any, e: any) => (open.delete(e.id), { value: undefined }))
  on('ui.panes', () => ({ value: [...open].map(id => ({ id, title: id, isPlaced: true, isShown: true, isFocused: false })) }))
  const ui = await $.ui.mount({ plugin: 'relay', component: 'AbovePrompt', surface: 'desktop', props: { bodyColumns: 80, hasSurvey: false } } as any)
  await ui.press({ key: 'toggle' })
  expect(open.size).toBe(1)
  await ui.press({ key: 'toggle' })
  expect(open.size).toBe(0)
  await ui.press({ key: 'share-open' })
  expect(open.size).toBe(1)
  // En mode partage, l'import reste proposé.
  files.set(`${DIR}gemini-a.md`, { text: '', mtimeMs: 1 })
  const pane = await $.ui.mount(PANE)
  await pane.press({ key: 'tab-fichiers' })
  await pane.press({ key: 'gemini-a.md' })
  expect(await pane.find({ type: 'Text', text: 'Share a conversation' })).toBeDefined()
  expect(await pane.find({ key: 'import' })).toBeDefined()
  await pane.unmount()
  await ui.unmount()
})
