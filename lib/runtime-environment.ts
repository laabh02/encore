import { AsyncLocalStorage } from "node:async_hooks";

// Workers supply request-scoped bindings; Node hosts (including Netlify)
// supply the same server-only settings via process.env.
const runtime = new AsyncLocalStorage<Record<string, unknown>>();

export function runWithRuntimeEnvironment<T>(bindings: object, run: () => T): T {
  return runtime.run(bindings as Record<string, unknown>, run);
}

export function readRuntimeSetting(key: string): string {
  const binding = runtime.getStore()?.[key];
  return (typeof binding === "string" && binding) || process.env[key] || "";
}
