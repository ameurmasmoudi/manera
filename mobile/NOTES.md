# Mobile migration: notes for review

Nothing is committed. Everything is in the working tree for review.

## What changed outside `mobile/`

| File | Change |
|---|---|
| `tsconfig.json` | `"exclude"` adds `mobile` (the app has its own TypeScript setup) |
| `eslint.config.mjs` | `mobile/**` ignored (the app has its own lint config) |
| `.vercelignore` (new) | `mobile/`, so Vercel never uploads or builds the app |

The backend code is unchanged in this pass, so no redeploy is needed for it.

## Open decisions (your call)

1. **Package id**: `com.manera.app` in `app.json`. It can't change after the app is installed without a reinstall, so pick the final one before you rely on it.
2. **App icon and splash**: a simple bouton face on the brand green, rendered from SVG (`assets/icon.png`, `android-icon-*.png`, `splash-icon.png`). Swap in the Superdesign icon if you prefer; keep the same file names.
3. **Wardrobe search**: the search toggle in the Wardrobe header was kept from the web. Drop it if the grid is enough.
4. **Taste**: it's a separate screen opened from Profile, not a section inside Profile.
5. **Delete item**: moved to a trash icon in the item screen's header, with a confirm dialog.
6. **Tweak chips** under the stylist's outfits use the web's labels. Check that they read well on a phone.
7. **Superdesign canvas**: the unused "drag-easy" draft (`8e346256-…`) can't be deleted from the CLI. Delete it on the canvas.
8. **Background removal model**: RMBG-1.4 (downloaded on first use, ~44 MB) is non-commercial only. Fine for personal use. Selling the app would need a BRIA licence or another model.

## Before the final build

1. `cp .env.example .env` and fill in `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_API_KEY` (see README).
2. Build with the commands in `README.md`.

## Tested on the emulator (Android 36, Pixel 7 profile)

Against a local copy of the backend with a fake wardrobe (the eval world), never Neon:

- All five tabs, item detail, Taste, the Add menu.
- Stylist: a real Gemini run streamed in, with bouton moving to the center, the working line, the carousel and bouton perching on the card. Rating "Good" saved.
- Item edit: status → Laundry saved; "Laundry done" cleared it.
- Add item from the gallery: model download, on-device background removal (clean transparent PNG), Gemini tags, saved.
- bouton: drag (resisting face, follows the finger), throw, landing squash, dizzy, fly back to his spot.

Bugs found and fixed while testing:

- onnxruntime wasn't linked at all (Inspo crashed the app): see `react-native.config.js`.
- `File.write()` / `move()` are async in SDK 58 and weren't awaited: the cut-out was read before it was written.
- Wardrobe grid wrapped to 2 columns on rounding.
- bouton roamed into the status bar, could land half off-screen after a throw, and showed twice while the Add menu was open.

Not tested: the camera (the emulator has none), and a real phone's speed for background removal.

**After changing `.env`:** clear Metro's cache before building (README), or the old URL and key stay baked in.
The production URL is `https://manera-beta.vercel.app`; per-deployment URLs sit behind Vercel's login.

## Known patches

- `node_modules/onnxruntime-react-native/android/build.gradle`: removed a block that uses Gradle's `VersionNumber` (removed in Gradle 9; the block only mattered for React Native < 0.71). Kept with `patch-package` (`patches/`), applied on `npm install`.
