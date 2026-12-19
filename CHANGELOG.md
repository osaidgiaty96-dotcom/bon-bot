# Changes in this copy

This is a modified version of Raganork-MD by Sourav K (https://github.com/souravkl11/raganork-md),
marked as changed under GPL-3.0 section 5(a). Upstream code is unchanged except where listed.

## 2026-12-19 — renamed and configured for BON BOT

- Renamed the bot to 𝑩𝑶𝑵 𝑩𝑶𝑻 everywhere the identity shows: `BOT_NAME` / `BOT_INFO` defaults,
  the linked-device name (`core/session/socket-options.js`), the startup message
  (`core/session/start-message.js`), the HTTP health reply and startup log (`core/app.js`),
  the album sender name, the audio tag, the AI persona, temp directory and user agent
  (`core/helpers.js`), and the package name/description.
- `AUTO_UPDATE` is off and `.update` is refused (`core/services/updater.js`), because pulling
  upstream would overwrite these changes. Point `REPO_URL` at this copy's own repository to
  re-enable updates.
- Added Modern Standard Arabic: `plugins/utils/lang/arabic.json` (menu, help, alive, settings
  labels that live in the language file) with English fallback for the rest, and the option in
  `core/config/catalog.js`. `LANGUAGE` now defaults to `arabic`.
- Menu: the channel link is appended to the menu caption and sent as a real CTA button under it
  (`plugins/commands.js`, `SUPPORT_GROUP`). Interactive buttons are on by default (`BUTTONS`).
- Defaults changed: prefix `.`, mode `public`, sticker pack `𝑩𝑶𝑵 𝑩𝑶𝑻;OSAID`, Arabic alive text.
- Menu image replaced (`plugins/utils/images/default.png`).
- Dockerfile builds from this source instead of cloning upstream, and sets `TZ=Africa/Casablanca`.
- The upstream license headers, `LICENSE` and `NOTICE` are kept as the license requires.

## 2026-12-19 — installable by anyone, session safety

- `readme.md`: added an Arabic install section (fork, Neon database, Render host, pairing code, keep-alive).
- `render.yaml`: optional Render blueprint (free plan, `SESSION=pair`, `DATABASE_URL` prompted at deploy).
- Default pairing code changed from the upstream brand to `BONBOT23` (`core/session/terminal-login.js`).
- Loud warning at boot, and in the owner's start message, when `DATABASE_URL` is missing on a cloud host,
  because the login would then live on disk and be lost on every redeploy (`core/app.js`, `core/session/start-message.js`).
