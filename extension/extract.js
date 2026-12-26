// Injecté dans la page ChatGPT, Gemini ou Claude. Que des déclarations de fonctions : le script peut être réinjecté sans erreur.

function siteName() {
  return { 'gemini.google.com': 'Gemini', 'claude.ai': 'Claude' }[location.hostname] || 'ChatGPT';
}

// Marque les lignes vides du texte brut et du code pour que le nettoyage final ne les supprime pas.
function keepBlankLines(s) {
  return s.replace(/\r\n?/g, '\n').replace(/\n(?=\n)/g, '\n\u0001');
}

function codeBlock(pre) {
  const code = pre.querySelector('.cm-content, code') || pre;
  const lines = code.querySelectorAll('.cm-line');
  const text = lines.length ? [...lines].map(l => l.textContent).join('\n')
    : code.matches('.cm-content') ? code.innerText : code.textContent;
  // Le site affiche parfois le langage dans un en-tête au lieu d'une classe.
  const first = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT).nextNode();
  const header = first && !code.contains(first) ? first.data.trim() : '';
  const lang = pre.dataset.language || (code.className.match(/language-([\w+#.-]+)/) || [])[1]
    || (/^[\w+#.-]{1,20}$/.test(header) ? header.toLowerCase() : '');
  const longest = Math.max(2, ...(text.match(/`+/g) || []).map(t => t.length));
  const fence = '`'.repeat(longest + 1);
  return `\n\n${fence}${lang}\n${keepBlankLines(text.replace(/\n$/, ''))}\n${fence}\n\n`;
}

function table(el) {
  const rows = [...el.rows].map(r => '| ' + [...r.cells].map(c =>
    toMarkdown(c).trim().replace(/\|/g, '\\|').replace(/\s*\n\s*/g, '<br>')).join(' | ') + ' |');
  if (!rows.length) return '';
  rows.splice(1, 0, '|' + ' --- |'.repeat(el.rows[0].cells.length));
  return `\n\n${rows.join('\n')}\n\n`;
}

function list(el) {
  let n = el.start || 1;
  const items = [...el.querySelectorAll('li')].filter(li => li.parentElement.closest('ul, ol') === el).map(li => {
    const mark = el.tagName === 'OL' ? `${n++}. ` : '- ';
    return mark + tidy(toMarkdown(li)).replace(/\n/g, '\n' + ' '.repeat(mark.length));
  });
  return `\n\n${items.join('\n')}\n\n`;
}

function tidy(s) {
  return s.replace(/\n(?: *\n)+/g, '\n\n').trim();
}

// Nom du fichier si ce bouton est une carte de fichier. Les extensions sont listées pour ne pas confondre avec un site (« exemple.com »).
function fileName(button) {
  // Le texte d'abord : l'étiquette peut être une phrase (« Open preview of cours.pdf »).
  return [button.textContent, button.getAttribute('aria-label') || ''].map(s => s.trim())
    .find(name => /^.{1,200}\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|csv|tsv|txt|md|tex|epub|zip|rar|7z|json|xml|ya?ml|html?|css|jsx?|tsx?|py|ipynb|java|c|cpp|h|cs|php|rb|go|rs|sql|sh|r|m|png|jpe?g|gif|webp|svg|heic|mp3|wav|m4a|mp4|mov)$/i.test(name)) || '';
}

function toMarkdown(n) {
  if (n.nodeType === Node.TEXT_NODE) {
    const raw = getComputedStyle(n.parentElement).whiteSpace.startsWith('pre');
    return raw ? keepBlankLines(n.data) : n.data.replace(/\s+/g, ' ');
  }
  if (n.nodeName === 'BUTTON' && fileName(n)) return `[fichier : ${fileName(n)}]`;
  if (n.nodeType !== Node.ELEMENT_NODE || n.matches('button:not([role="link"]), svg, style, script, img, .sr-only, [data-assistant-reasoning-summary], [data-markdown-copy="exclude"], [data-hide-from-message-actions]')) return '';
  if (n.matches('textarea')) return keepBlankLines(n.value); // brouillon proposé par Claude
  if (n.matches('[data-code-block], [data-testid="code-block"]')) return codeBlock(n);
  if (n.dataset.math) return n.tagName === 'DIV' ? `\n\n$$${n.dataset.math}$$\n\n` : `$${n.dataset.math}$`; // Gemini
  if (n.matches('[data-math-source]')) {
    const source = n.querySelector('annotation[encoding="application/x-tex"]')?.textContent || n.dataset.mathSource;
    const tex = source.trim().replace(/^(\$\$?|\\[([])\s*|\s*(\$\$?|\\[)\]])$/g, '');
    if (tex && tex !== 'true') return /^(true|block|display)$/.test(n.dataset.mathDisplay) ? `\n\n$$${tex}$$\n\n` : `$${tex}$`;
  }
  if (n.matches('.katex, .katex-display')) {
    const tex = n.querySelector('annotation[encoding="application/x-tex"]');
    if (tex) return n.matches('.katex-display') ? `\n\n$$${tex.textContent}$$\n\n` : `$${tex.textContent}$`;
  }
  const inner = () => [...n.childNodes].map(toMarkdown).join('');
  const wrap = m => { const s = inner(); return s.trim() ? s.replace(s.trim(), t => m + t + m) : s; }; // garde les espaces autour
  switch (n.tagName) {
    case 'PRE': return codeBlock(n);
    case 'TABLE': return table(n);
    case 'UL': case 'OL': return list(n);
    case 'BR': return '\n';
    case 'HR': return '\n\n---\n\n';
    case 'STRONG': case 'B': return wrap('**');
    case 'EM': case 'I': return wrap('*');
    case 'DEL': case 'S': return wrap('~~');
    case 'CODE': return n.textContent.includes('`') ? `\`\` ${n.textContent} \`\`` : `\`${n.textContent}\``;
    case 'BLOCKQUOTE': return `\n\n> ${tidy(inner()).replace(/\n/g, '\n> ')}\n\n`;
    case 'A': {
      const href = n.getAttribute('href') || '';
      const text = inner().trim();
      return text && /^https?:/.test(href) ? `[${text}](${href.replace(/[?&]utm_source=chatgpt\.com/, '')})` : text;
    }
    case 'H1': case 'H2': case 'H3': case 'H4': case 'H5': case 'H6':
      return `\n\n${'#'.repeat(+n.tagName[1])} ${inner().trim()}\n\n`;
    case 'P': case 'DIV': case 'SECTION': return `\n\n${inner()}\n\n`;
    default: return inner();
  }
}

function findTurns() {
  // ChatGPT sert plusieurs versions de sa page : on prend la première structure reconnue. Les dernières sont celles de Gemini et de Claude.
  for (const selector of ['[data-testid^="conversation-turn-"]', '[data-conversation-role]', '[data-message-role]', '[data-message-author-role]', '[data-test-id="user-query"], [data-test-id="model-response"]', 'article[data-transcript-row]']) {
    const found = [...document.querySelectorAll(selector)].filter(el => !el.parentElement.closest(selector));
    if (found.length) return found.map(marker => {
      // data-conversation-role est posé sur un titre invisible : le message est son parent.
      const el = marker.dataset.conversationRole ? marker.parentElement : marker;
      const number = +(el.dataset.testid?.match(/^conversation-turn-(\d+)$/)?.[1] ?? el.dataset.messagePosition ?? NaN);
      // data-transcript-key se répète d'un échange à l'autre : il faut aussi la clé de l'échange.
      const keys = ['turn', 'transcript'].map(k => marker.closest(`[data-${k}-key]`)?.getAttribute(`data-${k}-key`));
      // Gemini : la question et sa réponse partagent le même conteneur.
      const gemini = el.dataset.testId && el.closest('[id]') && `${el.closest('[id]').id}/${el.dataset.testId}`;
      return { el, number, key: number || gemini || (keys[0] && keys[1] && keys.join('/')) || el.dataset.messageId || el.id || el };
    });
  }
  return [];
}

function readTurn(turn) {
  const roles = '[data-message-author-role], [data-message-role]';
  const heading = turn.querySelector('[data-conversation-role]');
  const messages = heading || turn.dataset.testId || turn.dataset.perfRow || turn.matches(roles) ? [turn] : [...turn.querySelectorAll(roles)];
  const role = ((turn.dataset.testId === 'user-query' || turn.dataset.perfRow === 'human') && 'user') || heading?.dataset.conversationRole || turn.dataset.turn || messages[0]?.dataset.messageAuthorRole || messages[0]?.dataset.messageRole;
  const parts = messages.flatMap(m => {
    const body = '[data-assistant-markdown], [data-user-message-copy], [data-response-body], [data-user-message-bubble], [data-testid="user-prompt-content"], [data-inline-copy-host], [data-testid="user-message"], [data-reply-words], [data-hosted-part] textarea[data-copy-as-text]';
    const bodies = [...m.querySelectorAll(body)].filter(b => !m.contains(b.parentElement.closest(body)));
    return bodies.some(b => tidy(toMarkdown(b))) ? bodies : [m];
  });
  // Au-dessus du message : cartes des fichiers envoyés et passage cité.
  const outside = selector => [...turn.querySelectorAll(selector)].filter(e => !parts.some(p => p.contains(e)));
  const cards = outside('button').map(b => {
    const label = b.getAttribute('aria-label')?.trim();
    return fileName(b) || (role === 'user' && label && b.parentElement.textContent.includes(label) ? label : '');
  }).filter(Boolean);
  cards.push(...[...turn.querySelectorAll('[data-testid="file-card-open"]')].map(c => c.textContent.trim())); // fichiers créés par Claude
  const widgets = [...turn.querySelectorAll('[data-hosted-part]')].filter(w => w.textContent.trim() && !w.querySelector('textarea[data-copy-as-text], [data-testid="file-card-open"], [data-morph-key]')).length;
  const quotes = role === 'user' ? outside('span[title]').filter(s => !s.closest('button')).map(s => s.title.trim()) : [];
  const images = [...turn.querySelectorAll('img')].filter(i => i.getBoundingClientRect().width > 40 && !i.closest('[data-testid="TurnStatus"]')); // ignore les favicons et les vignettes d'étapes
  const text = [
    ...cards.map(name => `[fichier : ${name}]`),
    ...quotes.filter(Boolean).map(q => `> ${q.replace(/\s*\n\s*/g, '\n> ')}`),
    ...parts.map(p => tidy(toMarkdown(p)).replace(/\u0001/g, '')),
    ...Array(widgets).fill('[élément interactif non exporté]'),
    ...images.map(i => `[image non exportée : ${i.alt || 'sans description'}]`),
  ].filter(Boolean).join('\n\n');
  const files = [...cards, ...parts.flatMap(p => [...p.querySelectorAll('button')].map(fileName).filter(Boolean))];
  return { role: role === 'user' ? 'U' : 'A', text, images: images.length, files, widgets };
}

// Décrit la structure de la page sans aucun texte de la discussion : noms, longueurs et quelques valeurs fixes.
function diagnose() {
  const describe = el => el.tagName.toLowerCase() + [...el.attributes]
    .filter(a => a.name.startsWith('data-') || a.name === 'role')
    .map(a => `[${a.name}=${/^(true|false|user|assistant|block|inline|list|listitem|table|row|cell)?$/.test(a.value) ? a.value : '#' + a.value.length}]`).join('')
    + (el.matches('.sr-only') ? '.sr-only' : '') + ([...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.data.trim()) ? ' +texte' : '');
  const count = els => {
    const counts = {};
    for (const el of els) { const d = `${el.parentElement.tagName.toLowerCase()} > ${describe(el)}`; counts[d] = (counts[d] || 0) + 1; }
    return Object.entries(counts).map(([d, n]) => `${n} × ${d}`).join('\n');
  };
  const turns = findTurns();
  const sizes = t => `texte=${t.el.textContent.length} lu=${readTurn(t.el).text.length} hauteur=${Math.round(t.el.getBoundingClientRect().height)}`;
  return `lecture : ${(globalThis.repriseTrace || []).join(' | ')}\n` + turns.map(t => `${describe(t.el)} ${sizes(t)}\n`).join('') + (turns.length
    ? turns.slice(-2).map(t => `--- ${describe(t.el)}\n${count(t.el.querySelectorAll('*'))}`).join('\n')
    : `page: /${location.pathname.split('/')[1]}/…\n${count(document.querySelectorAll('main *'))}`);
}

async function exportConversation() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const scrollBox = el => {
    let box = el;
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    return box || document.scrollingElement;
  };

  // Amène le haut ou le bas du message à une fraction de la hauteur visible. Range, car le message peut être en « display: contents », sans position propre.
  const rect = el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect();
  };
  const scrollTo = (el, edge, fraction) => {
    const box = scrollBox(el);
    const top = box === document.scrollingElement ? 0 : box.getBoundingClientRect().top;
    box.scrollBy({ top: rect(el)[edge] - top - box.clientHeight * fraction, behavior: 'instant' });
  };

  // Un onglet caché ne charge pas tout : mieux vaut une erreur qu'un export incomplet.
  let wasHidden = document.hidden;
  document.addEventListener('visibilitychange', () => { wasHidden = true; }, { once: true });

  for (let i = 0; i < 30 && !findTurns().length; i++) await sleep(100);

  // Remonte jusqu'à ce qu'aucun message plus ancien ne se charge.
  for (let last, same = 0; same < 8 && findTurns()[0];) {
    const { el, key } = findTurns()[0];
    const box = scrollBox(el);
    const state = [typeof key === 'object' ? '' : key, box.scrollHeight, Math.round(box.scrollTop)].join();
    same = state === last ? same + 1 : 0;
    last = state;
    box.scrollBy({ top: -1e7, behavior: 'instant' });
    await sleep(400);
  }

  // Le site peut ne charger un message que lorsqu'il devient visible : on les fait défiler un par un.
  const turns = new Map();
  // Une réponse peut apparaître après la question suivante : l'ordre vient de la page, pas du moment de lecture.
  const order = [];
  const noteOrder = found => found.forEach(({ key }, i) => {
    if (order.includes(key)) return;
    const after = i ? order.indexOf(found[i - 1].key) + 1 : order.findIndex(k => found.some(t => t.key === k));
    order.splice(after < 0 ? order.length : after, 0, key);
  });
  globalThis.repriseTrace = []; // pour le diagnostic : longueurs seulement
  // Les messages hors écran peuvent être absents de la page : on descend avant de conclure que c'est fini.
  // Le dernier message affiché reste toujours visible, pour ne rien sauter si la page est lente.
  // Un grand vide entre deux échanges = messages pas encore affichés (le dernier échange, lui, peut rester affiché en permanence).
  const isGap = (a, b) => {
    if (a.el.dataset.testId) return false; // Gemini garde tous les messages chargés dans la page
    const [x, y] = [a, b].map(t => rect(t.el.closest('[data-turn-key]') || t.el));
    return y.top - x.bottom > 200;
  };
  let gaps = 0;
  const next = async () => {
    for (let i = 0; i < 20; i++) {
      const found = findTurns();
      noteOrder(found);
      const at = found.findIndex(t => !turns.has(t.key));
      // Claude numérote ses messages, et peut afficher le 13 avant le 11 : on attend le suivant.
      const skips = at >= 0 && found[at].el.dataset.perfRow && found[at].number > 1 && !turns.has(found[at].number - 1);
      const gap = skips || (at > 0 && isGap(found[at - 1], found[at]));
      // Deux questions de suite : la réponse n'est peut-être pas encore affichée.
      const late = at > 0 && [at - 1, at].every(n => readTurn(found[n].el).role === 'U');
      if (at >= 0 && (!(gap || late) || i === 19)) {
        if (gap) gaps++;
        return found[at];
      }
      if (skips && !at) scrollTo(found[0].el, 'top', 0.7); // le message manquant est au-dessus
      else if (found.length) scrollTo((found[at - 1] || found.at(-1)).el, 'bottom', 0.3);
      await sleep(150);
    }
  };
  let turn;
  while ((turn = await next())) {
    const { key, number } = turn;
    scrollTo(turn.el, 'top', 0);
    await sleep(60);
    let result;
    for (let i = 0; i < 30; i++) {
      const live = findTurns().find(t => t.key === key);
      result = live && readTurn(live.el);
      if (result?.text) break;
      await sleep(100);
    }
    repriseTrace.push(result ? `${result.role} ${result.text.length}` : 'disparu');
    turns.set(key, { number, ...(result || { role: 'A', text: '', images: 0, files: [] }) });
  }
  if (!turns.size) throw new Error(tr("Aucun message trouvé. Ouvre une discussion ; si elle est déjà ouverte, copie le diagnostic et envoie-le à Claude.",
    'No message found. Open a conversation; if one is already open, copy the diagnostic and send it to Claude.',
    'No se encontró ningún mensaje. Abre una conversación; si ya hay una abierta, copia el diagnóstico y envíalo a Claude.'));

  if (wasHidden) throw new Error(tr("L'onglet a été masqué pendant la lecture, des messages manqueraient. Garde-le visible et recommence.",
    'The tab was hidden while reading, so messages would be missing. Keep it visible and try again.',
    'La pestaña se ocultó durante la lectura y faltarían mensajes. Mantenla visible y vuelve a intentarlo.'));

  const all = order.map(key => turns.get(key));
  if (all.every(t => !t.text)) throw new Error(tr(`${all.length} messages trouvés, mais leur texte est illisible. Rien n'a été exporté : copie le diagnostic et envoie-le à Claude.`,
    `${all.length} messages found, but their text is unreadable. Nothing was exported: copy the diagnostic and send it to Claude.`,
    `${all.length} mensajes encontrados, pero su texto es ilegible. No se exportó nada: copia el diagnóstico y envíalo a Claude.`));
  if (all[0].number) all.sort((a, b) => a.number - b.number);
  const ids = all.map((t, i) => t.number || i + 1);
  const empty = ids.filter((_, i) => !all[i].text);
  const images = all.reduce((n, t) => n + t.images, 0);
  const warnings = [];
  if (document.querySelector('[data-testid="stop-button"], [data-message-streaming], [data-is-streaming="true"], [data-turn-status]:not([data-turn-status="settled"])')) warnings.push(tr('Une réponse est encore en cours.', 'A reply is still being written.', 'Aún se está escribiendo una respuesta.'));
  if (ids[0] > 2) warnings.push(tr('Le début de la discussion semble manquer.', 'The start of the conversation seems to be missing.', 'Parece que falta el principio de la conversación.'));
  if (ids.at(-1) - ids[0] + 1 !== ids.length) warnings.push(tr('Des messages semblent manquer au milieu.', 'Some messages seem to be missing in the middle.', 'Parece que faltan mensajes en medio.'));
  const total = +document.querySelector('article[data-message-count]')?.dataset.messageCount; // Claude annonce le total
  if (total > ids.length) warnings.push(tr(`${total - ids.length} message(s) sur ${total} n'ont pas été lus.`, `${total - ids.length} of ${total} message(s) were not read.`, `No se leyeron ${total - ids.length} de ${total} mensaje(s).`));
  if (gaps) warnings.push(tr(`${gaps} zone(s) de la discussion n'ont pas pu être lues.`, `${gaps} part(s) of the conversation could not be read.`, `No se pudieron leer ${gaps} parte(s) de la conversación.`));
  const unanswered = ids.filter((_, i) => all[i].role === 'U' && all[i + 1]?.role === 'U');
  if (unanswered.length) warnings.push(tr(`Réponse peut-être manquante après le(s) message(s) ${unanswered.join(', ')}.`, `A reply may be missing after message(s) ${unanswered.join(', ')}.`, `Puede faltar una respuesta después de los mensaje(s) ${unanswered.join(', ')}.`));
  if (empty.length) warnings.push(tr(`${empty.length} message(s) vide(s) ou illisible(s) : ${empty.join(', ')}.`, `${empty.length} empty or unreadable message(s): ${empty.join(', ')}.`, `${empty.length} mensaje(s) vacío(s) o ilegible(s): ${empty.join(', ')}.`));
  const files = [...new Set(all.flatMap(t => t.files))];
  if (files.length) warnings.push(tr(`${files.length} fichier(s) non inclus dans l'export : ${files.join(', ')}. Garde-les à part ; ceux créés par l'IA peuvent expirer.`,
    `${files.length} file(s) not included in the export: ${files.join(', ')}. Keep them separately; files made by the AI can expire.`,
    `${files.length} archivo(s) no incluido(s) en la exportación: ${files.join(', ')}. Guárdalos aparte; los creados por la IA pueden caducar.`));
  const widgets = all.reduce((n, t) => n + (t.widgets || 0), 0);
  if (widgets) warnings.push(tr(`${widgets} élément(s) interactif(s) non exporté(s).`, `${widgets} interactive element(s) not exported.`, `${widgets} elemento(s) interactivo(s) no exportado(s).`));
  if (images) warnings.push(tr(`${images} image(s) non exportée(s).`, `${images} image(s) not exported.`, `${images} imagen(es) no exportada(s).`));

  const title = document.title.replace(/^ChatGPT\s*[-–|]\s*|\s*[-–|]\s*(ChatGPT|Claude|(Google )?Gemini)$/g, '') || 'discussion';
  const markdown = [
    '---',
    `source: ${siteName()}`,
    `titre: ${JSON.stringify(title)}`,
    `url: ${location.origin + location.pathname}`,
    `exporté: ${new Date().toISOString()}`,
    `messages: ${ids.length}`,
    `avertissements: ${JSON.stringify(warnings)}`,
    '---',
    ...ids.map((id, i) => `\n=== ${all[i].role} ${id} ===\n${all[i].text || '[message vide ou illisible]'}`),
    '',
  ].join('\n');
  return { source: siteName(), title, markdown, count: ids.length, warnings };
}
