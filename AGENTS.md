# Agent instructions

## Shipping changes

- **Always push all completed changes directly to `main`.** Do not leave finished work on a branch or uncommitted.
- **Changes must build cleanly.** Run `npm run build` (type check plus production build) before every push, and do not push if it fails.
- **Every push to `main` deploys automatically to GitHub Pages** through `.github/workflows/deploy.yml`. After pushing, confirm the run succeeded (`gh run watch`) and that https://krugou.github.io/calm-signal-field/ loads. If the deployment fails, fix it straight away.

## Project notes

- `lively/LivelyProperties.json` is the single source of setting names, defaults and ranges. `src/settings.ts` imports it. Palette order must match `src/palettes.ts`.
- `lively/` is copied into `dist/`, and the build zips `dist/` into `calm-signal-field.zip`, the importable Lively package.
- Lively gives URL wallpapers no audio, pause events or Customise menu. Those need the zip. Keep both routes working.
- The build must also run from `file://` (Lively's CefSharp player), so the script is a plain deferred one, not a module.
- Keep it calm: no flashes, no hard cuts. Every input is eased before it reaches the renderer.
