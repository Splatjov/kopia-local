const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

// Native screens use StyleSheet. Ignore CSS imported by web dependencies.
const config = getDefaultConfig(__dirname);
// Metro inlines the demo flag. A subsequent store build must never reuse the demo transform.
config.cacheVersion = [
  config.cacheVersion,
  process.env.EXPO_PUBLIC_BUILD_PROFILE,
  "external-wallet-v1",
  process.env.EXPO_PUBLIC_DEMO_FRIENDS === "1" ? "demo-friends" : "contacts-only",
].join(":");
const emptyStyles = path.resolve(__dirname, "src/stubs/empty-css.js");

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.endsWith(".css")) {
    return { type: "sourceFile", filePath: emptyStyles };
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
