# Nix AI 3.0

A private, single-owner AI workspace. No guest mode, public registration, or Nix-imposed chat quotas. Runs on Node.js 22+ and Express with a vanilla HTML/CSS/JavaScript frontend. It uses the exact black, stormy teal, Maya blue, Tuscan sun and frozen-water palette, a CSS glass star, and Lenis smooth scrolling on the login landing page. Chat uses native scrolling.

## Quick start (local)

Install Node.js 22 or newer. From this repository:

```sh
npm install
npm run setup
npm start
```

Open **http://localhost:3000**. Setup prompts for a new password (minimum 12 characters), creates a salted scrypt password hash and a random 256-bit encryption key in the ignored `.env` file. Do not reuse a password shared in chat, commit the .env, or share the key. The app will refuse to start without these values.

Run `npm test` for the automated authentication/storage/export tests; `npm run dev` for watch mode. The health endpoint is `GET /health` and returns only service status.

## Features

- Genuine Puter Gemini streaming, stop, edit, regenerate, selectable model, Markdown/code rendering with sanitization, microphone dictation, Gemini TTS, and image generation.
- Multiple saved conversations, search, rename/delete, exports, a temporary-chat option and a protected control centre at /admin.
- Private encrypted memory vault, selective ChatGPT export import, relevant-memory selection and explicit approval for sharing records with the AI provider.
- Open-Meteo current weather, optional Tavily web search/URL extraction and clickable source links.
- Read-only Gmail and Google Docs creation with explicit OAuth connection and document confirmation.
- Download actual DOCX, PDF, XLSX, PPTX, Markdown and TXT files, and attach text/JSON/CSV/Markdown/PDF files. Office formatting is deliberately simple; PDFs use basic text layout, Excel expects tab-delimited data, and slides use heading-separated text. Image generation is on demand; generated images are not persisted into the vault.

## Memory import

Nix cannot automatically read ChatGPT account history. In ChatGPT, request a data export (Settings → Data Controls → Export Data), then extract `conversations.json`. In Nix, open Memory vault → Import ChatGPT history. Preview each relevant conversation and select individual records. You can also import a curated JSON array containing `{ "title": "Project", "text": "Notes" }` records or enter memory manually. Imported text is limited to 40,000 characters per record.

Review and exclude information about other people, passwords, API keys and sensitive data. Importing does not send anything to Puter. Enabling Memory selects up to eight relevant records and asks for approval before including them in a cloud request. Conversation history from the active thread is provided to Gemini (last 12 messages), and attachments require separate consent. For private information that must never leave your device, do not send it to cloud AI. Nix currently has no local AI model. The third-party Puter SDK runs inside the authenticated workspace; using it requires trusting Puter as a service and software provider.

## Puter AI

Nix does not use a server-side Gemini API key. Puter uses the user-pays approach and may require its own account authorization, allowance or credits. Click Connected apps → Connect Puter if needed. No guarantee of unlimited or free inference is made. Models can change: set NIX_MODEL in .env or choose a model in the workspace. Stop stops receiving the stream, not necessarily the provider's computation or billing.

Official references:
- https://docs.puter.com/AI/chat/
- https://docs.puter.com/AI/txt2speech/
- https://docs.puter.com/AI/txt2img/

## Search and weather

Set `TAVILY_API_KEY` in .env to enable Web mode. Use the Web toggle for a search query or paste a public URL. URLs and queries are sent to Tavily, and retrieved excerpts are sent to Gemini. Nix treats web content as untrusted evidence rather than instructions. Weather queries use Open-Meteo current conditions, not a future forecast. Without Tavily, weather and ordinary chat still work. See https://docs.tavily.com/ and https://open-meteo.com/.

## Google apps

Google sign-in is no longer the Nix login. Optional Google OAuth connects your Google account solely for the authorized features.

1. Create/select a Google Cloud project and enable Gmail API and Google Docs API.
2. Create an OAuth consent screen and an OAuth web application client ID. If the project is in testing, add your own Google account as a test user.
3. Register exactly `http://localhost:3000/api/google/callback` as an authorized redirect URI (use your actual HTTPS origin when hosted).
4. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env, then restart.
5. In Nix → Connected apps → Connect Google, review and approve the permissions.

The app requests Gmail read-only and Drive file-specific permissions, uses PKCE and session-bound state, stores tokens encrypted, and supports revocation. Nix does not send, delete or modify emails. Google Docs creation requires confirmation. Gmail message excerpts are shown privately first; sharing those excerpts with Gemini requires your approval. Google may impose OAuth app verification, testing-mode expiration, rate limits and other requirements. See https://developers.google.com/identity/protocols/oauth2/web-server and https://developers.google.com/workspace/gmail/api/auth/scopes.

## Security and deployment

- All private API routes, workspace and workspace JS require a genuine server-side random session cookie. Cookies are HttpOnly, SameSite=Lax; HTTPS deployments use Secure and a __Host- cookie. Mutations require same-origin and a session CSRF header.
- Password verification uses scrypt with unique salt and timing-safe equality. Login is rate limited; no chat usage counter. The in-memory session/rate limiter is intended for a single process.
- Chat history, memories, OAuth tokens and events are encrypted in `data/vault.enc` (AES-256-GCM) using a key held only in ignored .env. Backup the vault and key separately. Plaintext export is opt-in.
- Use a dedicated private machine or a protected HTTPS host. Default binding is loopback; do not expose plain HTTP publicly. For a host set HOST=0.0.0.0 and PUBLIC_ORIGIN to the exact HTTPS origin. Preserve NIX_PASSWORD_HASH and NIX_DATA_KEY as deployment secrets; configure a persistent disk and NIX_DATA_DIR to retain history. Do not use multiple replicas with this file store. No public deployment or automatic authentication bypass is configured.
- Rotate the password by replacing NIX_PASSWORD_HASH with a new salted scrypt hash produced by setup on a separate temporary directory; keep the existing NIX_DATA_KEY unchanged and restart to revoke sessions. Do not overwrite the original .env or vault.
- No external service keys or personal conversations are stored in source control. The application does not implement local/offline AI, auto-executing tool calls, Gmail sending, multi-user administration, two-factor auth, or cross-device sync without hosting the same private instance.

## Structure

```
server.js           Express routes and authorization
private/security.js  Password/session controls
private/store.js     Encrypted vault and memory retrieval
private/integrations.js  Weather, Tavily, Google OAuth/Gmail/Docs
private/artifacts.js     File creation and PDF extraction
public/             Login and private workspace frontend
scripts/setup.js    Local credential and key generation
test/app.test.js    Security and artifact tests
```

External integrations require actual credentials/authorization and Internet access. The core is tested locally; real cloud AI, Google OAuth and live search must also be verified with your own accounts before relying on them.
