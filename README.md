# Pangodroid

An independent, open-source Android client for [Pangolin](https://github.com/fosrl/pangolin).
Manage your Pangolin server from your phone: first-run setup, public resources,
targets, access rules, request logs and sites.

Built on the UI shell of [Dockdroid](https://github.com/Biblolab/Dockdroid) /
[DockMobile](https://github.com/flugheim/dockmobile) (MIT, Kenneth Flugheim).

## Download

Get the latest APK from [GitHub Releases](https://github.com/Biblolab/Pangodroid/releases/latest).

Android will usually show a Play Protect warning because the app is sideloaded. Tap **More details → Install anyway**. The APK is signed with the project's release key.

## What it does

- **First-run setup wizard** — paste the Pangolin setup token, create the admin account,
  organization and local site, then the app mints its own API key.
- **App lock** — optional 4-digit PIN on launch and when returning from the background;
  manage it under Settings → Security.
- **Connect to an existing server** — sign in with the admin email/password (creates an API
  key automatically) or paste an API key + organization ID.
- **Resources** — list, search, site online/local status, create public resources with their
  first target, edit name/subdomain/domain, toggle SSO/block access, enable/disable and delete.
- **Targets** — add, edit, enable/disable, delete and pick the site.
- **Access rules** — ordered list with priority, Bypass Auth (ACCEPT), Pass to Auth (PASS),
  Block Access (DROP), Path/Country/IP/CIDR/ASN/Region/Method matching, enable/disable and
  move up/down to reorder.
- **Request logs** — 1h / 24h / 7d range, Allowed/Blocked and resource filters, host/path/IP
  search, load more, human reason labels, one-tap suggested **Bypass Auth** rule for blocked
  paths, and a details sheet with headers, query, metadata and user agent.
- **Themes and languages** — ten color themes (including Pangolin and Pangodroid) and
  English, Norwegian, Spanish and French; credentials are stored encrypted with SecureStore.

## Build

Uses Expo SDK 57 with the committed Android project. GitHub Actions builds a release APK on
every push to `main`; tags like `v1.0.0` publish a GitHub Release with `pangodroid.apk`.

```bash
npm ci
npx tsc --noEmit
npm test
npx expo lint
```

## Security

The API key is stored on-device with `expo-secure-store`. During first-run setup or sign-in the
app briefly uses a Pangolin dashboard session cookie to create the organization/API key and
then logs the session out.
