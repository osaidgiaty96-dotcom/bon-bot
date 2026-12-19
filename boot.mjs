// Enzonic launcher: generate the Prisma client, sync the schema, then run the bot
// under a supervisor so a WhatsApp "restart required" (515) gets a clean process.
import { spawn, spawnSync } from "node:child_process";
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

let restarts = 0;
function run() {
  const child = spawn(process.execPath, ["dist/auth/connect.js"], { stdio: "inherit", cwd: dir });
  child.on("exit", (code, signal) => {
    restarts += 1;
    console.log(`[boot] bot exited (code ${code}, signal ${signal}) — restart #${restarts} in 2s`);
    if (restarts > 200) {
      console.error("[boot] too many restarts, stopping");
      process.exit(1);
    }
    setTimeout(run, 2000);
  });
}
run();
setInterval(() => {}, 60000);
