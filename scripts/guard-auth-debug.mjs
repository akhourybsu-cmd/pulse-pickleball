import { readFileSync } from "node:fs";

// auth-js tests writes and deletes before reading this optional flag during
// module evaluation. A browser can allow both operations while denying reads.
// Limit the fallback to that single debug preference, leaving auth and the
// browser's Storage implementation untouched.
const locks = /@supabase[\\/]auth-js[\\/]dist[\\/]module[\\/]lib[\\/]locks\.js$/;
export function guardDebugPreference(code) {
  const read = "globalThis.localStorage.getItem('supabase.gotrue-js.locks.debug')";
  return code.replace(read, `(() => { try { return ${read} } catch { return null } })()`);
}

export const authDebugBuild = {
  name: "pulse-optional-auth-debug",
  enforce: "pre",
  transform(code, id) {
    if (locks.test(id)) return guardDebugPreference(code);
  },
};

// Development pre-bundles dependencies before Vite's transform hook runs.
export const authDebugDev = {
  name: "pulse-optional-auth-debug",
  setup(build) {
    build.onLoad({ filter: locks }, ({ path }) => ({ contents: guardDebugPreference(readFileSync(path, "utf8")) }));
  },
};
