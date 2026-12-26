// Langue choisie dans le menu ou dans le panneau de Claude Code, sinon celle du navigateur. Que des fonctions : peut être réinjecté.
async function loadLang() {
  const { lang } = (await globalThis.chrome?.storage?.local.get('lang')) ?? {};
  globalThis.repriseLang = ['fr', 'en', 'es'].find(l => l === (lang || navigator.language.slice(0, 2))) || 'en';
}

function tr(fr, en, es) {
  return { fr, en, es }[globalThis.repriseLang] ?? fr;
}
