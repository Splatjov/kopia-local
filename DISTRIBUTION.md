# Signed builds and distribution

These steps produce signed release builds. They need your own signing credentials; none are stored in this repository. Change the app identifiers in `app.json` first if you distribute your own copy.

## Android

Regenerate Android from the Expo config and build with JDK 21:

```sh
npx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease
```

Local Gradle builds produce an unsigned release. Only debug builds use the debug keystore. EAS supplies its own signing configuration.

Sign the APK (or the AAB for Google Play) with your own upload key. Keep that key safe: Android only installs updates signed with the same key and application ID. Do not build from a stale `android/` directory; a clean prebuild keeps the manifest in step with `app.json`.

## iOS

With an Expo account and App Store Connect credentials:

```sh
eas build --platform ios --profile production
```

A local Xcode archive needs an Apple Distribution certificate and an App Store provisioning profile.
