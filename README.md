# KOPIA Local

KOPIA Local is an independent iOS and Android app for students at Constructor University. Check your timetable, grades and Moodle assignments, look up the dining menu and see when the next bus or train leaves.

The app connects directly to CampusNet and Moodle. Academic credentials and saved study data stay on your device.

> [!IMPORTANT]
> KOPIA Local is unofficial. It is not affiliated with or endorsed by Constructor University, Scolarest, VBN or the other services it connects to. These services can change without notice. Review the first-launch notice before signing in.

## Getting started

You need Node.js 24 LTS (22.13+ also works; Node 23 is not supported) and a development build (the app uses native modules, so Expo Go is not enough).

```sh
npm ci
npm test
npx expo run:ios      # or: npx expo run:android
```

`script/build_and_run.sh --ios-simulator` uses the generated iOS workspace and builds a Release app for the booted simulator.

Use a native build to connect to campus services. Run `npm run web` for a preview of the interface.

## Device storage and network access

- `src/engine/` is the on-device engine: CampusNet and Moodle sign-in and HTML parsing, academic calendar, transit and dining. It is plain TypeScript with no React Native imports, so `npm run test:engine` runs its tests under Node.
- HTML is parsed with parse5 (the same tree a browser builds) and queried with Cheerio.
- Each service session has its own cookie jar (`tough-cookie`). The app's transport (`src/local/transport.native.ts`) sends requests with the system cookie store disabled, so cookies only ever live in that jar, which is saved in the keychain and removed on sign-out.
- `src/local/campus-account.ts` keeps the account in the keychain, resumes saved sessions and signs in again once when a session expires. Repeated wrong passwords pause sign-in to protect the account from a lockout.

The Study tab labels its sample schedule and results when CampusNet is disconnected. Social demo profiles are disabled by default.

## Social profiles and Bluetooth

Bump is off by default. Enable it at first launch or in Settings → Social. Nearby users can see your name while the Bump screen is active. Leaving the screen or finishing the exchange stops Bluetooth discovery. Each phone creates its own keys (Ed25519 for signatures, X25519 for encryption) and keeps them in the keychain.

Open Bump on both phones and tap them together to exchange signed profile cards over Bluetooth LE.

The Bluetooth exchange is the local `modules/kopia-nearby` Expo module (CoreBluetooth on iOS, BLE GATT on Android). Both phones need KOPIA Local open; there is no background delivery.

The friend count is local. Open Bump on both phones to exchange encrypted profiles or send edits. The high-resolution portrait stays on the device. Bump sends an optimized JPEG.

## Transport and dining

KOPIA Local fetches [VBN GTFS-Realtime](https://www.vbn.de/service/entwicklerinfos/open-data-und-open-service) predictions directly. Missing or ambiguous predictions leave the scheduled time unchanged.

The phone checks timetable versions weekly on unmetered Wi-Fi or Ethernet and retries earlier when coverage runs short. The OS schedules background work. Opening the app, returning to it or reconnecting to Wi-Fi also triggers overdue work. VBN buses 94 and 95 come from the [Transitous archive](https://github.com/public-transport/transitous/wiki/Using-Transitous-data) and RS1 from the [GTFS.de regional rail feed](https://gtfs.de/en/feeds/de_rv/). The first download uses roughly 92 MB. Native readers stream the relevant ZIP entries, and the app stores just the campus timetables in SQLite. An interrupted or invalid update leaves the last successful copy in place. The command `python3 script/refresh-transit.py` only regenerates the optional bundled fallback for new installations. See [data credits](THIRD_PARTY_NOTICES.md).

Scolarest publishes a seven-column PDF. The parser uses the dates in the publication caption because the document header can contain dates from a previous week. PDFKit and Vision on iOS and bundled ML Kit on Android run locally. Rebuild both native projects after adding these modules. If a sheet changes layout, use the original PDF link.

## Themes and widgets

Settings → Appearance picks System, Light or Dark and one of six accent colours; the app restarts to apply them. The home-screen widgets (expo-widgets on iPhone, react-native-android-widget on Android) use the same accent and follow light and dark mode.

## Checks

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
```

## Running your own build

Change the iOS bundle identifier and Android application ID in `app.json` before distributing a build. See [signing instructions](DISTRIBUTION.md).

## License

KOPIA Local is free software: you can redistribute it and/or modify it under the terms of the [GNU Affero General Public License v3.0](./LICENSE). It is provided without any warranty. Third-party components keep their own licenses; see [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
