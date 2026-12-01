# Environment banner and OTA: how the App knows where it points

## The rule (src/services/ambiente.js, decided by the API host the App uses)

| API host in use | Build variable `EXPO_PUBLIC_APP_ENV` | Banner |
|---|---|---|
| production | unset, `production` or anything not listed below | **none** (team phones never see a red alert) |
| production | `development`, `staging`, `preview`, `test` | **red alert**: a test build pointing at production |
| staging | any | purple `AMBIENTE STAGING · API <host>` |
| any other host, or a malformed URL | any | purple `API NO RECONOCIDA · <host>` (never silent) |

The build variable only adds information. The host decides.

## How the variables reach each kind of build (verified in the Expo docs, 2026-12-01)

Sources: https://docs.expo.dev/eas/environment-variables/usage.md, https://docs.expo.dev/eas-update/getting-started/, https://docs.expo.dev/eas/json/

- **EAS Build** (`eas build --profile <name>`): the `env` block of the profile in `eas.json` is applied to the build. This is what `development`, `staging`, `internal` and `production` set in this repo.
- **EAS Update** (`eas update`): the docs say only the variables of the Expo Services (EAS) environment named by `--environment` are used. The `eas.json` build profile `env` is **not** documented as applied to updates. The flag is required in SDK 55 and later. This App is SDK 54.
- **Inlining:** `EXPO_PUBLIC_*` values are replaced inline in the exported bundle. An OTA bundle carries whatever was in its own export.

## What this means for an OTA

An `eas update` published **without** `--environment` carries no `EXPO_PUBLIC_APP_ENV`, so it is treated as unset. On the production API host that means **no banner**. This is the intended outcome for the team's phones.

The API URL is the default (production) in an OTA unless an `EXPO_PUBLIC_API_URL` was in the bundle, which no profile sets for production. So an OTA cannot silently point production users at staging. The only way that happens is an explicit `EXPO_PUBLIC_API_URL` at export time.

Before any OTA publish, the owner approves the exact command. Check that it does not carry a staging `EXPO_PUBLIC_API_URL`.

## Dry run (not performed)

No dry run was done. No `eas-cli` is installed in the checked environments, and the App worktree has no `node_modules`. Installing the toolchain for a check that publishes nothing was not worth it. The conclusion above rests on the documentation only. The first real `eas update` must be verified by the owner from the App's bundle, or by a check on a test channel.

## Tests

`node --test src/services/ambiente.test.js`: the production host without an explicit env is hidden; the staging host is purple; an explicit non-production env on the production host is red; an unknown or malformed host is purple, never silent.
