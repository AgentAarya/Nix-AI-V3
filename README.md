# Nix AI 3.0 — GitHub Pages edition

Static, password-locked, single-device personal AI workspace. No Firebase, no private server, no database subscription. The public site contains only generic code; it cannot authenticate a single global owner. Each browser creates its own separate encrypted vault. A visitor cannot see your local vault but can load the same generic interface and create their own. If you require exclusive access to the application itself rather than to your data, use the original private Node.js edition.

## Quick start

Open the deployed HTTPS site. On first use, create a strong, unique password (minimum 12 characters). The vault is saved in this browser's IndexedDB, encrypted with AES-GCM using a key derived with PBKDF2-HMAC-SHA-256 (600,000 iterations, random 32-byte salt). Passwords are never stored or sent. Wrong passwords cannot decrypt the vault. Lock/reload requires the password again. There is no password recovery. Use Control centre → Download encrypted backup before clearing site data. Restore an encrypted backup from the lock screen; it replaces the current vault only after successful decryption. Backups can move between browsers; there is no automatic synchronization. Avoid concurrently editing the same vault in multiple tabs.

Open Memory vault to add records or import a reviewed ChatGPT conversations.json/curated {title,text} array; never publish the export in GitHub. Memory and attachments require approval before sending to Gemini. History from the last 12 messages in the active conversation is sent to Puter. Conversation, memory, events and the optional Tavily key are encrypted at rest; third-party scripts execute inside the unlocked webpage. Protect your browser, GitHub account, and password. Do not treat browser storage as isolation from malicious or compromised same-origin code or extensions. Use offline AI instead if data must never leave your device.

## Integrations

- Puter: connect in Connected apps. Gemini streaming, image generation, TTS, dictation. Provider authorization, availability, limits and charges may apply. Nix imposes no daily chat limit.
- Tavily: add your own key via Connected apps → Web search. It is stored only in the encrypted local vault and sent to Tavily with requests. It is visible in your browser's developer tools while used. Direct browser calls depend on Tavily CORS and can fail; there is no insecure public proxy. Never commit a key. Weather uses Open-Meteo with no key.
- Google: create a Google OAuth web client, authorize the **origin** of the deployed site (e.g. https://agentaarya.github.io, not the path), enable Gmail and Docs APIs, add yourself as a test user if required, then save the public client ID in Connected apps. No client secret is needed. Google Identity Services opens a consent popup and returns a short-lived access token kept in memory. Gmail is read-only; summaries use snippets. Docs creation requires confirmation. Reconnect upon expiry.
- Document studio: DOCX, XLSX, PPTX and PDF generation downloads pinned, integrity-checked libraries on demand. Markdown and TXT are native. Formatting is basic; spreadsheets use tab-separated columns, slides use short lines. PDF attachments are not supported in this static edition; convert to text first. The original Node edition supports PDF extraction.
- Core UI retains the Nix palette, Lenis landing-page scrolling, streaming output, chat history, edit/regenerate, temporary chat and a control centre.

## Deployment

Publish this folder as a static website using GitHub Pages. It contains index.html, CSS, JavaScript ES modules, locally vendored UI libraries and .nojekyll. No build command, environment variables, Node.js server or API keys in the repo. If using a separate Pages repository, place these files at its root, then Settings → Pages → Deploy from a branch → gh-pages → / (root) → Save. Private repositories require an eligible GitHub plan for Pages; public Pages sites expose the source code regardless of the lock screen. Never include private memory, backups, passwords, or API keys in the published files.

For local testing, run `python -m http.server 8765 --directory pages` from the parent repository and visit http://localhost:8765. The JavaScript Web Crypto APIs require a secure context (HTTPS or localhost).


Deployment source: `gh-pages` root. Website: https://agentaarya.github.io/Nix-AI-V3/.
