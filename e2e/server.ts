import { testAdmin } from "../scripts/synthetic.mjs";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import type { FullConfig } from "@playwright/test";
import { seedPhotos } from "./photo-fixtures";

// Own the Next process directly. Windows shell wrappers can outlive Playwright.
export default async function start(config: FullConfig) {
  const base = config.projects.find((p) => p.use.baseURL)?.use.baseURL;
  if (!base) throw Error("Missing E2E base URL");
  const url = new URL(base);
  const probe = createServer();
  probe.listen(Number(url.port), url.hostname);
  await once(probe, "listening");
  probe.close();
  await once(probe, "close");
  const admin = await testAdmin();
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      url.hostname,
      "-p",
      url.port,
    ],
    {
      stdio: "inherit",
      env: { ...process.env, TPC_APP_ORIGIN: url.origin, TPC_MEDIA_TEST: "1" },
    },
  );
  const stopped = once(child, "exit");
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await stopped;
  }
  try {
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null)
        throw Error("Next exited before becoming ready");
      const response = await fetch(url, {
        signal: AbortSignal.timeout(2000),
      }).catch(() => null);
      if (response?.ok) {
        await response.body?.cancel();
        await seedPhotos(url.origin, admin);
        process.env.TPC_TEST_ACCESS = admin.token;
        return stop;
      }
      await pause(150);
    }
    throw Error("Next did not start");
  } catch (error) {
    await stop();
    throw error;
  }
}
