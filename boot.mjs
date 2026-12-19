// Enzonic launcher: generate the Prisma client, sync the schema, then start the bot.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const prismaBin = path.join(dir, "node_modules", ".bin", "prisma");
for (const args of [["generate"], ["db", "push", "--skip-generate", "--accept-data-loss"]]) {
  try {
    const r = spawnSync(prismaBin, args, { stdio: "inherit", cwd: dir });
    if (r.error) console.error("[boot] prisma", args.join(" "), "could not run:", r.error.message);
    else if (r.status !== 0) console.error("[boot] prisma", args.join(" "), "exited with code", r.status);
  } catch (e) {
    console.error("[boot] prisma", args.join(" "), "failed:", e && e.message);
  }
}
await import("./dist/auth/connect.js");
