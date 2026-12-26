function saveFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return name;
}

// Partagé par le menu et par l'export lancé depuis Claude.
function saveMarkdown({ title, source }, markdown) {
  const name = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase();
  return saveFile(`${source.toLowerCase()}-${name || 'discussion'}-${new Date().toISOString().slice(0, 10)}.md`, markdown, 'text/markdown');
}
