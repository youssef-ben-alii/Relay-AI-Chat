// Fait travailler l'onglet ouvert par le panneau derrière celui de l'utilisateur.
// Un onglet caché ne charge pas les messages de ChatGPT : « focus emulation » le garde actif sans l'afficher.
async function sendToBack({ id, windowId }) {
  await chrome.debugger.attach({ tabId: id }, '1.3');
  await chrome.debugger.sendCommand({ tabId: id }, 'Emulation.setFocusEmulationEnabled', { enabled: true });
  const tabs = await chrome.tabs.query({ windowId });
  const [previous] = tabs.filter(t => t.id !== id).sort((a, b) => b.lastAccessed - a.lastAccessed);
  if (previous && tabs.find(t => t.id === id)?.active) await chrome.tabs.update(previous.id, { active: true });
}

chrome.runtime.onMessage.addListener((message, { tab }, reply) => {
  if (!tab) return;
  if (message === 'fermer') chrome.tabs.remove(tab.id);
  if (message === 'libérer') chrome.debugger.detach({ tabId: tab.id }).catch(() => {});
  if (message === 'arrière-plan') {
    // En cas d'échec, l'onglet reste simplement devant et l'export marche quand même.
    sendToBack(tab).catch(e => console.warn('Relay :', e.message)).then(() => reply(true));
    return true;
  }
});
