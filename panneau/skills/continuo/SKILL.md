---
name: continuo
description: Retoma aquí una conversación de ChatGPT, Gemini o Claude, o pasa esta sesión a otra IA. Igual que /reprendre.
argument-hint: "[keyword | list | link | file.md | to chatgpt]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/skills/reprendre/SKILL.md` and follow it exactly, with this request in place of its own request. Responde en español, salvo que el usuario escriba en otro idioma.

Request: $ARGUMENTS
