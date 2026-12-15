import assert from "node:assert/strict";
import test from "node:test";
import signing from "../plugins/release-signing.js";

test("the Expo plugin removes the default debug key only from the release variant", () => {
  const source = `buildTypes {
    debug {
      signingConfig signingConfigs.debug
    }
    release {
      signingConfig signingConfigs.debug
      minifyEnabled true
    }
  }`;
  const result = signing.removeDebugSigning(source);
  const [debug, release] = result.split("release");
  assert.match(debug, /signingConfigs.debug/);
  assert.doesNotMatch(release, /signingConfig/);
  assert.match(release, /minifyEnabled true/);
  assert.equal(signing.removeDebugSigning(result), result);
  assert.throws(() => signing.removeDebugSigning("no build types"));
});
