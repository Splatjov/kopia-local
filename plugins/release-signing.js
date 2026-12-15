// Local releases are unsigned until the operator signs them. EAS injects its own signing config.
function removeDebugSigning(source) {
  const block = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{)([^{}]*)(?=\})/;
  if (!block.test(source)) throw new Error("Cannot verify Android release signing.");
  return source.replace(block, (_, start, body) => {
    const cleaned = body.replace(/^\s*signingConfig\s+signingConfigs\.debug\s*$/m, "");
    if (/signingConfigs.*debug/i.test(cleaned)) throw new Error("Refusing to sign Android release with a debug key.");
    return start + cleaned;
  });
}
module.exports = { removeDebugSigning };
