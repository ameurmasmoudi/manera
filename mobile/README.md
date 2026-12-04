# Manera for Android

The Expo app that replaces the web pages. It talks to the same backend: the Next.js API on Vercel,
locked by the app key (`src/proxy.ts` in the repo root).

It's its own package (own `package.json`, `node_modules`, lint and typecheck). It only reads the
backend's **types** from `../src`, with `import type`, so no server code ends up in the app.

## Setup

```bash
cd mobile
npm install
cp .env.example .env   # then fill in both values
```

`.env` (git-ignored) is baked into the APK at build time:

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_API_URL` | The production domain, `https://manera-beta.vercel.app`. Not a deployment URL like `manera-8up8audyf-….vercel.app`: those sit behind Vercel's login and the app can't get through |
| `EXPO_PUBLIC_API_KEY` | The `MANERA_API_KEY` set on Vercel |

Anyone holding the APK can extract the key, so don't share the APK. To revoke it, generate a new key
(`openssl rand -base64 32`), set it on Vercel, update `.env` and rebuild.

## Build the APK (no EAS, no Android Studio)

Needs JDK 21 and the Android SDK. On this laptop both live in the home folder
(`~/.local/jdks/jdk-21…` and `~/Android/Sdk`):

```bash
export JAVA_HOME=$(echo ~/.local/jdks/jdk-21*) ANDROID_HOME=~/Android/Sdk
export PATH=$JAVA_HOME/bin:$PATH
npx expo prebuild --platform android --clean
rm -rf /tmp/metro-cache /tmp/metro-file-map-*   # else an old .env value can stay baked in
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. Install it with
`adb install -r …` (USB debugging on) or copy it to the phone and open it.

The release build is signed with the debug keystore that `prebuild` generates. That's fine to
install on your own phone. The Play Store would need a real signing key.

`android/` is generated from `app.json` and is git-ignored: change native settings in `app.json`, never in
`android/`.

## Checks

```bash
npm run typecheck
npm run lint
```

## Layout

| Path | What |
|---|---|
| `src/app/(tabs)/` | The five tabs: Stylist (`index`), History, Wardrobe, Inspo, Profile |
| `src/app/item/[id].tsx` | Item detail and edit |
| `src/app/add.tsx` | Add an item: photo → cut-out → Gemini tags → review |
| `src/app/taste.tsx` | Your taste (opened from Profile) |
| `src/components/bouton.tsx` | bouton's rig, all states, on Reanimated + SVG |
| `src/components/bouton-roamer.tsx` | The one bouton, on a layer above all the tabs (`BoutonLayer`); screens ask for him with `useBouton`: roaming, pinned spots, drag → throw → dizzy |
| `src/lib/api.ts` | Backend calls with the key |
| `src/lib/image.ts` | Shrink, background removal (RMBG-1.4 on ONNX Runtime), white copy for Gemini |
| `src/lib/types.ts` | Types from the backend, plus the few value lists the UI needs |

Background removal downloads RMBG-1.4 (about 44 MB) the first time, then keeps it in the app's files.
RMBG-1.4 is free for non-commercial use only.
