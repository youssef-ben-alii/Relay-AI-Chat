// Le panneau de Claude Code ouvre la page avec #reprise-liste-<id>-<langue> ou #reprise-export-<id>-<langue>, puis attend un fichier dans Téléchargements :
// la discussion en .md, sinon reprise-<id>.json (liste ou erreur). Un seul fichier par onglet, car Chrome bloque les suivants.

// Titres et liens de la barre latérale, en la faisant défiler pour charger les plus anciens.
async function listConversations() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const links = () => [...document.querySelectorAll('a[href*="/c/"], a[data-conversation-id][href*="/app/"], a[href^="/chat/"]')];
  const wait = async () => { for (let i = 0; i < 40 && !links().length; i++) await sleep(250); };
  await wait();
  if (!links().length) {
    document.querySelector('[data-app-shell-sidebar-toggle]')?.click();
    await wait();
  }
  // shortcut: environ 100 discussions, à augmenter si les plus anciennes manquent.
  for (let last = 0, same = 0; same < 3 && links().length && links().length < 100;) {
    same = links().length === last ? same + 1 : 0;
    last = links().length;
    // Tout en bas de la barre : la suite ne se charge que là. Sans effet sur les éléments qui ne défilent pas.
    for (let el = links().at(-1); el; el = el.parentElement) el.scrollTop = 1e7;
    await sleep(900);
  }
  if (!links().length) throw new Error(tr(`Aucune discussion trouvée. Vérifie que tu es connecté à ${siteName()}`, `No conversation found. Check that you are signed in to ${siteName()}`, `No se encontró ninguna conversación. Comprueba que has iniciado sesión en ${siteName()}`));
  return [...new Map(links().map(a => [a.origin + a.pathname, (a.querySelector('[data-row-name]') || a).textContent.trim().slice(0, 100) || tr('Sans titre', 'Untitled', 'Sin título')]))]
    .map(([url, titre]) => ({ url, titre }));
}

async function runJob(job, id, lang) {
  let answer;
  try {
    if (lang) await chrome.storage.local.set({ lang }); // le menu suit la langue du panneau
    await loadLang();
    await chrome.runtime.sendMessage('arrière-plan');
    if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
    if (job === 'liste') answer = { discussions: await listConversations() };
    else {
      document.dispatchEvent(new Event('reprise-export'));
      let state;
      do {
        await new Promise(r => setTimeout(r, 300));
        state = JSON.parse(document.documentElement.dataset.repriseStatus);
      } while (state.état === 'en cours');
      if (state.erreur) answer = { erreur: state.erreur };
    }
  } catch (e) {
    answer = { erreur: e.message };
  }
  if (answer) saveFile(`reprise-${id}.json`, JSON.stringify(answer), 'application/json');
  // En cas d'erreur, l'onglet reste ouvert pour que l'utilisateur voie la page.
  setTimeout(() => chrome.runtime.sendMessage(answer?.erreur ? 'libérer' : 'fermer'), 2000);
}

// #reprise-coller : met la fiche du presse-papiers dans une nouvelle discussion, sans l'envoyer.
// N'importe quel site peut ouvrir ce lien : on ne colle donc qu'une fiche, et on demande s'il y a déjà un texte.
async function pasteHandoff() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const find = () => [...document.querySelectorAll('[contenteditable="true"][role="textbox"]')].find(e => e.getBoundingClientRect().width > 200);
  for (let i = 0; i < 80 && !find(); i++) await sleep(250);
  await sleep(1500); // le site remet un éventuel brouillon
  const box = find();
  history.replaceState(history.state, '', location.pathname + location.search); // recharger la page ne recolle pas
  if (!box) return;
  box.focus();
  let text = '';
  // Premier collage intercepté : il sert à lire le presse-papiers sans le montrer à la page.
  const peek = e => { text = e.clipboardData.getData('text/plain'); e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('paste', peek, true);
  document.execCommand('paste');
  removeEventListener('paste', peek, true);
  if (!/^(Voici la fiche d'une discussion|Here is the summary of a conversation|Aquí tienes la ficha de una conversación)/.test(text)) return;
  if (box.textContent.trim()) {
    await loadLang();
    if (!confirm(tr('Un texte est déjà écrit ici. Ajouter la fiche à la suite ?', 'There is already some text here. Add the summary after it?', 'Ya hay un texto escrito aquí. ¿Añadir la ficha a continuación?'))) return;
    box.focus();
    getSelection().selectAllChildren(box);
    getSelection().collapseToEnd();
    await sleep(100); // l'éditeur du site suit le curseur avec un léger retard
    // Une espace et non un saut de ligne : certains éditeurs prennent un saut de ligne pour « Envoyer ».
    document.execCommand('insertText', false, ' ');
  }
  document.execCommand('paste');
}

if (location.hash === '#reprise-coller') pasteHandoff();
const repriseJob = location.hash.match(/^#reprise-(liste|export)-(\d+)(?:-(fr|en|es))?$/);
if (repriseJob) runJob(repriseJob[1], repriseJob[2], repriseJob[3]);
