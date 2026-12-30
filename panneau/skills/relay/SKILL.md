---
name: relay
description: Continue a ChatGPT, Gemini or Claude conversation here, or hand this session to another AI. Same as /reprendre.
argument-hint: "[keyword | list | link | file.md | to chatgpt]"
disable-model-invocation: true
---

Read `${CLAUDE_PLUGIN_ROOT}/skills/reprendre/SKILL.md` and follow it exactly, with this request in place of its own request. Reply in the user's language.

Request: $ARGUMENTS
