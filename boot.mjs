// Enzonic launcher: sync the Prisma schema once, then start the bot.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const prismaBin = path.join(dir, "node_modules", ".bin", "prisma");
try {
  const r = spawnSync(prismaBin, ["db", "push", "--skip-generate", "--accept-data-loss"], {
    stdio: "inherit",
    cwd: dir,
  });
  if (r.error) console.error("[boot] prisma db push could not run:", r.error.message);
  else if (r.status !== 0) console.error("[boot] prisma db push exited with code", r.status);
} catch (e) {
  console.error("[boot] prisma db push failed:", e && e.message);
}
await import("./dist/auth/connect.js");
