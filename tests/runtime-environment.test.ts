import assert from "node:assert/strict";
import test from "node:test";
import { readRuntimeSetting, runWithRuntimeEnvironment } from "../lib/runtime-environment.ts";

test("Node hosting uses environment variables and Worker bindings stay request-local", async () => {
  const key = "ENCORE_RUNTIME_TEST_ONLY";
  const prior = process.env[key];
  process.env[key] = "node-test-value";
  try {
    assert.equal(readRuntimeSetting(key), "node-test-value");
    await Promise.all([
      runWithRuntimeEnvironment({ [key]: "worker-a" }, async () => {
        await Promise.resolve();
        assert.equal(readRuntimeSetting(key), "worker-a");
      }),
      runWithRuntimeEnvironment({ [key]: "worker-b" }, async () => {
        await Promise.resolve();
        assert.equal(readRuntimeSetting(key), "worker-b");
      }),
    ]);
    assert.equal(readRuntimeSetting(key), "node-test-value");
    assert.equal(readRuntimeSetting("ENCORE_UNSET_TEST_ONLY"), "");
  } finally {
    if (prior === undefined) delete process.env[key];
    else process.env[key] = prior;
  }
});
