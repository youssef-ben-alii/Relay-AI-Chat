# Relay

[English](README.md)

Exporte une discussion ChatGPT, Gemini ou Claude (claude.ai) en Markdown et la reprend dans Claude Code en lisant le minimum. Rien n'est envoyé à un serveur par l'extension.

![Le panneau Relay dans Claude Code](docs/panel.png)

## Installation

Il faut Claude Code 2.1.275 ou plus récent.

**1. Relay dans Claude Code** (le panneau et les commandes). Au choix :

- Colle cette phrase dans Claude Code :

  > Installe Relay avec `claude plugin install relay --marketplace youssef-ben-alii/Relay-AI-Chat`, puis guide-moi pour l'extension du navigateur en suivant l'étape 7 du skill `reprendre` de ce plugin.

- Ou, dans un terminal :

  ```
  claude plugin install relay --marketplace youssef-ben-alii/Relay-AI-Chat
  ```

Ouvre ensuite une nouvelle session.

**2. L'extension du navigateur** (Chrome, Edge ou Brave), une seule fois. Le navigateur interdit à un programme de l'installer à ta place. Tape `/relay installer` : Claude copie le chemin du dossier et te guide.

1. Ouvre `chrome://extensions` et active le **mode développeur**.
2. Clique sur **Charger l'extension non empaquetée**, colle le chemin et valide.
3. Épingle « Relay » dans la barre du navigateur.

**Mettre à jour** : `claude plugin marketplace update relay`, puis `claude plugin update relay@relay`, puis ⟳ sur la carte de Relay dans `chrome://extensions`.

## Panneau dans Claude Code

Le dossier `panneau` est un mod de Claude Code. **⟲ Relay**, au-dessus de la zone de saisie, ouvre ou cache le panneau (ou tape `/relay-panel`). Il démarre en anglais : choisis **Français** en haut.

1. Choisis l'IA, puis **Charger mes discussions**.
2. Choisis la discussion ; la recherche filtre les titres.
3. **Importer dans Claude** la reprend dans la session en cours. **Exporter le fichier** crée le `.md` à envoyer à quelqu'un ; **Ouvrir le dossier** montre où il est. **Partager…** ouvre la fenêtre de partage de Windows avec le fichier joint : WhatsApp, Outlook, Teams, etc., selon les applications installées. Le fichier part en `.txt`, lisible sur tous les téléphones ; Relay l'importe comme un `.md`. Si `/reprendre` a déjà créé une fiche pour cette discussion, elle est placée en tête : le destinataire reprend sans tout relire. Le panneau indique si elle manque.

**↗ Partager**, à côté de **⟲ Relay**, ouvre le panneau pour partager directement : IA, discussion, puis application. Rien n'est envoyé avant que tu choisisses un destinataire. Sur Mac, le fichier s'affiche dans le Finder, à partager de là.

L'onglet **Claude** a deux modes, comme l'app : **Chat** (discussions de claude.ai) et **Code**. **Code** liste les 60 sessions les plus récentes enregistrées sur ce PC (pas celles du cloud), sans navigateur ni extension. L'export garde tes messages et les réponses de Claude ; les commandes, leurs résultats et le contenu des fichiers n'y sont pas. Les secrets repérés sont masqués, mais relis le fichier avant de l'envoyer. Pour simplement continuer une session, rouvre-la dans Claude Code.

L'onglet **Fichiers** liste les `chatgpt-*`, `gemini-*` et `claude-*` (`.md` ou `.txt`) de Téléchargements. Un fichier reçu doit garder son nom.

Le panneau ouvre un onglet dans Chrome, Brave ou Edge (le premier trouvé, dans cet ordre), en arrière-plan, que l'extension ferme quand elle a fini. Le navigateur affiche alors un bandeau disant que « Relay » le débogue : c'est normal, ne clique pas sur **Annuler**. Lister et exporter ne consomment aucun token ; importer en consomme, car Claude lit la fiche. Il faut Windows, ou un Mac avec Chrome ; l'extension à jour ; et les téléchargements dans le dossier Téléchargements.

## Langue

Français, English ou Español : choisis en haut du panneau, ou avec **FR / EN / ES** dans le menu de l'extension. L'extension suit la langue du panneau dès la prochaine liste ou le prochain export lancé depuis celui-ci. Les discussions ne sont pas traduites, et les repères des fichiers (`titre:`, `# Fiche de reprise`, `[fichier : …]`) restent en français : un fichier exporté dans une langue s'ouvre dans les autres. `/relay`, `/reprendre` et `/continuo` font la même chose. `/continue` n'est pas possible : Claude Code l'utilise déjà.

## Utilisation sans le panneau

1. Dans une discussion ChatGPT, Gemini ou Claude, ouvre le menu Relay, puis **Copier la demande de fiche**. Colle-la dans la discussion et attends la réponse. Si tu n'as plus de quota, saute cette étape : Claude créera la fiche, en lisant la discussion une fois.
2. Clique sur **Exporter la discussion**.
3. Dans Claude Code : `/reprendre`.

| Commande | Effet |
|---|---|
| `/reprendre` | Reprend le dernier export |
| `/reprendre installer` | Guide l'installation de l'extension du navigateur |
| `/reprendre bayes` | Cherche une discussion par mot-clé, et l'exporte depuis le site si besoin |
| `/reprendre liste` | Montre les exports et les discussions récentes |
| `/reprendre https://…` (lien ChatGPT, Gemini ou Claude) | Exporte cette discussion, puis la reprend |
| `/reprendre fourier + bayes` | Réunit plusieurs discussions et signale leurs contradictions |
| `/reprendre vers chatgpt` | Écrit la fiche de la session en cours, ouvre une nouvelle discussion ChatGPT (ou `gemini`, `claude`) et l'y colle. Relis-la, puis envoie-la toi-même (à faire avant la fin du quota) |
| `/reprendre chemin/du/fichier.md` | Importe un fichier, par exemple reçu de quelqu'un |

Si tu as continué une discussion après l'avoir reprise, réexporte-la : `/reprendre` lit seulement les nouveaux messages et met la fiche à jour.

L'export depuis `/reprendre` demande [Claude in Chrome](https://chromewebstore.google.com/detail/fcoeoabgfenejglbffodgkkbkcdhcgfn), connecté au même compte que Claude Code. Il masque toujours les secrets repérés. Le menu de l'extension marche sans lui.

**Partager** : envoie le fichier `.md`. L'autre personne l'ouvre avec `/reprendre`. Relis-le avant : la détection des secrets ne trouve pas tout.

## Limites

- Secrets masqués : mots de passe, clés et jetons courants, codes PIN, cartes bancaires et IBAN, en français, anglais et espagnol. Les e-mails, téléphones, adresses et noms ne le sont pas, ni un mot de passe écrit sans aucun mot qui l'annonce. Relis toujours avant d'envoyer. **Partager…** masque toujours la copie envoyée ; dans le menu de l'extension, **Exporter tel quel** ne masque rien.
- L'autorisation « débogueur » est large. L'extension ne s'en sert que pour garder actif l'onglet ouvert par le panneau : sans elle, ChatGPT ne charge pas les messages d'un onglet caché.
- L'autorisation « presse-papiers » sert seulement à coller la fiche dans une nouvelle discussion. Tout autre contenu est ignoré, et si un texte est déjà écrit, l'extension demande avant d'ajouter la fiche à la suite.
- L'extension a un accès permanent à chatgpt.com, gemini.google.com et claude.ai, nécessaire pour l'export lancé par Claude ou par le panneau.
- ChatGPT, Gemini et Claude seulement. Le contenu des artefacts Claude n'est pas exporté. Une session Claude Code peut contenir des messages annulés par un retour en arrière. Le panneau liste environ 100 discussions par site. Si un site change sa page, l'export peut casser.
- Le contenu des images et des fichiers joints n'est pas exporté : seuls leurs noms le sont, avec un avertissement. Mets les fichiers utiles à côté de l'export ; télécharge vite ceux créés par l'IA, car ils peuvent expirer.
- Seule la version affichée de chaque réponse est exportée, pas les réponses régénérées.

## Test

- Extension : `python -m http.server` dans ce dossier, puis ouvre `http://localhost:8000/test/test.html`. La page doit afficher « OK ».
- Panneau : `claude plugin test panneau`.

## Licence

[MIT](LICENSE)
