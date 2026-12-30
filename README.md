# Relay

[Français](README.fr.md)

Exports a ChatGPT, Gemini or Claude (claude.ai) conversation to Markdown and picks it up in Claude Code, reading as little as possible. The extension sends nothing to any server.

## Installation

You need Claude Code 2.1.275 or later.

**1. Relay in Claude Code** (the panel and the commands). Either:

- Paste this into Claude Code:

  > Install Relay with `claude plugin install relay --marketplace youssef-ben-alii/Relay-AI-Chat`, then guide me through the browser extension by following step 7 of this plugin's `reprendre` skill. Answer in English.

- Or, in a terminal:

  ```
  claude plugin install relay --marketplace youssef-ben-alii/Relay-AI-Chat
  ```

Then open a new session.

**2. The browser extension** (Chrome, Edge or Brave), once. Browsers don't let a program install it for you. Type `/relay install`: Claude copies the folder path and guides you.

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked**, paste the path and confirm.
3. Pin "Relay" to the browser toolbar.

**Updating**: `claude plugin marketplace update relay`, then `claude plugin update relay@relay`, then ⟳ on the Relay card in `chrome://extensions`.

## The panel in Claude Code

**⟲ Relay**, above the prompt box, opens or hides the panel (or type `/relay-panel`). It starts in French: choose **English** at the top.

1. Choose the AI, then load your conversations.
2. Choose a conversation; the search box filters titles.
3. Import it into the current session, export it as a `.md` file, or share it. On Windows, sharing opens the system share window with the file attached (WhatsApp, Outlook, Teams, etc., depending on your apps); on Mac, the file is shown in Finder. The shared file is a `.txt`, readable on any phone, and Relay imports it like a `.md`. If a summary of the conversation already exists, it goes at the top, so the recipient doesn't have to reread everything.

Nothing is sent until you choose a recipient.

The **Claude** tab has two modes: **Chat** (claude.ai conversations) and **Code**. **Code** lists the 60 most recent sessions saved on this computer (not cloud ones), with no browser or extension needed. The export keeps your messages and Claude's replies, but not commands, their results or file contents.

The files tab lists the `chatgpt-*`, `gemini-*` and `claude-*` files (`.md` or `.txt`) in your Downloads folder. A file you receive must keep its name.

For websites, the panel opens a background tab in Chrome, Brave or Edge (the first one found, in that order), and the extension closes it when done. The browser then shows a banner saying "Relay" is debugging it: this is expected, don't click **Cancel**. Listing and exporting use no tokens; importing does, because Claude reads the summary. You need Windows, or a Mac with Chrome, and downloads must go to your Downloads folder.

## Language

French, English or Spanish: choose at the top of the panel, or with **FR / EN / ES** in the extension menu. Conversations are not translated, and the markers inside files (`titre:`, `# Fiche de reprise`, `[fichier : …]`) stay in French so that a file exported in one language opens in the others. `/relay`, `/reprendre` and `/continuo` do the same thing. `/continue` is not possible: Claude Code already uses it.

## Without the panel

1. In a ChatGPT, Gemini or Claude conversation, open the Relay menu and copy the summary request. Paste it into the conversation and wait for the answer. If you have no quota left, skip this step: Claude will write the summary by reading the conversation once.
2. Export the conversation from the same menu.
3. In Claude Code: `/relay`.

| Command | Effect |
|---|---|
| `/relay` | Resumes the latest export |
| `/relay install` | Guides you through installing the browser extension |
| `/relay [name conversation]` | Finds a conversation by keyword, and exports it from the site if needed |
| `/relay list` | Shows exports and recent conversations |
| `/relay https://…` (ChatGPT, Gemini or Claude link) | Exports that conversation, then resumes it |
| `/relay [name conversation 1] + [name conversation 2]` | Combines several conversations and points out contradictions |
| `/relay to chatgpt` | Summarizes the current session, opens a new ChatGPT conversation (or `gemini`, `claude`) and pastes the summary. Review it, then send it yourself (do this before your quota runs out) |
| `/relay path/to/file.md` | Imports a file, for example one someone sent you |

If you continued a conversation after resuming it, export it again: `/relay` reads only the new messages and updates the summary.

Exporting from `/relay` requires [Claude in Chrome](https://chromewebstore.google.com/detail/fcoeoabgfenejglbffodgkkbkcdhcgfn), signed in to the same account as Claude Code. The extension menu works without it.

## Limits

- **Secrets**: common passwords, keys and tokens, PINs, bank cards and IBANs are masked, in French, English and Spanish. Emails, phone numbers, addresses and names are not, nor is a password written with no word announcing it. Always review a file before sending it. Sharing from the panel and exporting from `/relay` always mask; the extension menu's "export as is" option masks nothing.
- **Debugger permission**: it is broad. The extension uses it only to keep the tab opened by the panel active: without it, ChatGPT doesn't load messages in a hidden tab.
- **Clipboard permission**: used only to paste the summary into a new conversation. Anything else is ignored, and if you have already typed something, the extension asks before adding the summary after it.
- **Site access**: the extension has permanent access to chatgpt.com, gemini.google.com and claude.ai, needed for exports started by Claude or the panel.
- ChatGPT, Gemini and Claude only. Claude artifact contents are not exported. A Claude Code session may contain messages undone by rewinding. The panel lists about 100 conversations per site. If a site changes its page, exporting may break.
- Images and attachments are not exported: only their names are, with a warning. Put useful files next to the export, and download AI-generated ones quickly, as they can expire.
- Only the displayed version of each reply is exported, not regenerated ones.

## Tests

- Extension: run `python -m http.server` in this folder, then open `http://localhost:8000/test/test.html`. The page must show "OK".
- Panel: `claude plugin test panneau`.

## License

[MIT](LICENSE)
