// Lance l'export quand Claude envoie « reprise-export » à la page. La discussion va dans un fichier, la page ne reçoit que l'état.
// Les secrets sont toujours masqués ici, car Claude lira le fichier. Le menu permet d'exporter tel quel.
document.addEventListener('reprise-export', async () => {
  const report = state => { document.documentElement.dataset.repriseStatus = JSON.stringify(state); };
  if (document.documentElement.dataset.repriseStatus?.includes('en cours')) return;
  report({ état: 'en cours' });
  try {
    await loadLang();
    for (let i = 0; i < 60 && !findTurns().length; i++) await new Promise(r => setTimeout(r, 250));
    const result = await exportConversation();
    const { text, count } = maskSecrets(result.markdown);
    report({ état: 'terminé', fichier: saveMarkdown(result, text), messages: result.count, avertissements: result.warnings, secretsMasqués: count });
  } catch (e) {
    report({ état: 'échec', erreur: e.message });
  }
});
