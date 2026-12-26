// Même modèle que dans skill/reprendre/SKILL.md : modifier les deux ensemble.
// Le titre « Fiche de reprise » sert de repère : il reste le même dans toutes les langues.
const briefPrompt = () => tr(`Rédige une fiche pour qu'une autre IA reprenne cette discussion sans la relire. Commence par le titre de niveau 1 « Fiche de reprise », puis ces sections de niveau 2 :
Objectif ; État actuel ; Décisions (avec la raison de chacune) ; Contraintes et préférences ; Reste à faire ; Fichiers (contenu utile de chacun et ce qui en a été tiré) ; Pistes écartées (et pourquoi) ; Sommaire (les sujets abordés, avec pour chacun 2 ou 3 mots-clés exacts à rechercher dans la discussion).
Sois factuel, n'invente rien et signale ce qui est incertain. Ne recopie ni code long ni mot de passe, mais donne le mot-clé qui permet de les retrouver.`,
`Write a summary so that another AI can continue this conversation without rereading it. Start with the level-1 heading "Fiche de reprise" (keep it exactly as is), then these level-2 sections:
Goal; Current state; Decisions (with the reason for each); Constraints and preferences; Still to do; Files (useful content of each and what was taken from it); Discarded options (and why); Contents (the topics covered, each with 2 or 3 exact keywords to search for in the conversation).
Be factual, invent nothing and flag anything uncertain. Do not copy long code or passwords, but give the keyword that lets someone find them.`,
`Redacta una ficha para que otra IA retome esta conversación sin releerla. Empieza con el título de nivel 1 «Fiche de reprise» (déjalo exactamente así) y sigue con estas secciones de nivel 2:
Objetivo; Estado actual; Decisiones (con el motivo de cada una); Restricciones y preferencias; Pendiente; Archivos (contenido útil de cada uno y qué se sacó de él); Opciones descartadas (y por qué); Índice (los temas tratados, cada uno con 2 o 3 palabras clave exactas para buscar en la conversación).
Sé objetivo, no inventes nada y señala lo que sea incierto. No copies código largo ni contraseñas, pero da la palabra clave que permita encontrarlos.`);

const $ = id => document.getElementById(id);
const say = text => { $('status').textContent = text; };

function translate() {
  document.documentElement.lang = $('lang').value = repriseLang;
  for (const el of document.querySelectorAll('[data-en]')) {
    el.dataset.fr ??= el.textContent;
    el.textContent = el.dataset[repriseLang];
  }
}
loadLang().then(translate);
$('lang').onchange = async () => {
  await chrome.storage.local.set({ lang: $('lang').value });
  await loadLang();
  translate();
  say('');
};

const copyFailed = e => tr(`Copie impossible : ${e.message}`, `Could not copy: ${e.message}`, `No se pudo copiar: ${e.message}`);

function download(result, markdown) {
  const file = saveMarkdown(result, markdown);
  $('choice').hidden = true;
  say([tr(`${result.count} messages exportés vers ${file}`, `${result.count} messages exported to ${file}`, `${result.count} mensajes exportados a ${file}`), ...result.warnings.map(w => `⚠ ${w}`)].join('\n'));
}

$('brief').onclick = async () => {
  try {
    await navigator.clipboard.writeText(briefPrompt());
    say(tr('Demande copiée. Colle-la dans la discussion, attends la réponse, puis exporte.', 'Request copied. Paste it into the conversation, wait for the reply, then export.', 'Petición copiada. Pégala en la conversación, espera la respuesta y luego exporta.'));
  } catch (e) {
    say(copyFailed(e));
  }
};

$('export').onclick = async () => {
  $('choice').hidden = $('diagnostic').hidden = true;
  $('export').disabled = true;
  say(tr('Lecture de la discussion… garde ce menu ouvert.', 'Reading the conversation… keep this menu open.', 'Leyendo la conversación… deja este menú abierto.'));
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab.url || !['chatgpt.com', 'gemini.google.com', 'claude.ai'].includes(new URL(tab.url).hostname)) throw new Error(tr('Ouvre une discussion sur chatgpt.com, gemini.google.com ou claude.ai.', 'Open a conversation on chatgpt.com, gemini.google.com or claude.ai.', 'Abre una conversación en chatgpt.com, gemini.google.com o claude.ai.'));
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ['lang.js', 'extract.js'] });
    const [{ result }] = await chrome.scripting.executeScript({
      target,
      args: [repriseLang],
      func: lang => (globalThis.repriseLang = lang, exportConversation()).catch(e => ({ error: e.message })).then(r => ({ ...r, diagnostic: diagnose() })),
    });
    if (result?.diagnostic) {
      $('diagnostic').onclick = () => navigator.clipboard.writeText(result.diagnostic)
        .then(() => say(tr('Diagnostic copié.', 'Diagnostic copied.', 'Diagnóstico copiado.')), e => say(copyFailed(e)));
      $('diagnostic').hidden = false;
    }
    if (!result || result.error) throw new Error(result?.error || tr('La page n’a rien renvoyé.', 'The page returned nothing.', 'La página no devolvió nada.'));
    const masked = maskSecrets(result.markdown);
    if (!masked.count) return download(result, result.markdown);
    $('masked').onclick = () => download(result, masked.text);
    $('raw').onclick = () => download(result, result.markdown);
    $('choice').hidden = false;
    say(tr(`⚠ ${masked.count} mot(s) de passe ou clé(s) possible(s). Masque-les si tu comptes partager le fichier.`, `⚠ ${masked.count} possible password(s) or key(s). Hide them if you plan to share the file.`, `⚠ ${masked.count} posible(s) contraseña(s) o clave(s). Ocúltalas si vas a compartir el archivo.`));
  } catch (e) {
    say(tr(`Échec de l’export : ${e.message}`, `Export failed: ${e.message}`, `Error al exportar: ${e.message}`));
  } finally {
    $('export').disabled = false;
  }
};
