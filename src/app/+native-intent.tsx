export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // AuthSession handles the callback. Keep its parameters out of navigation state.
  if (/^constructors:\/\/\/?(?:[?#]|$)/iu.test(path)) return initial ? "/" : null;
  // Old exchange links only open the Social tab.
  return /^(?:(?:kopia-local|constructors):\/\/\/?|\/)?(?:add|e)\//iu.test(path) ? "/social" : path;
}
