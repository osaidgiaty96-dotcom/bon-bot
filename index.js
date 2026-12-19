// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const path = require("path");
const fs = require("fs");
if (fs.existsSync("./config.env")) {
  require("dotenv").config({ path: "./config.env" });
}

// No request may hang a command. axios has no timeout of its own, so one slow
// endpoint held the reply forever and looked like a dead command. This caps every
// call that does not set its own, and the ones that do keep their own value.
try {
  const axios = require("axios");
  if (!axios.defaults.timeout) axios.defaults.timeout = 25000;
} catch (_) {}

// ---------------------------------------------------------------------------
// Supervisor.
//
// The free host does not restart a process that exits, so a single crash leaves
// the bot dead until someone presses Start. Without BON_SUPERVISOR this file
// stays alive as a small parent that runs the real bot as a child, restarts it
// when it exits, and appends everything to bot.log so the next death leaves
// evidence instead of guesses. With BON_SUPERVISOR=1 it is the bot itself.
// ---------------------------------------------------------------------------
const LOG_PATH = path.join(__dirname, "bot.log");
const LOG_MAX_BYTES = 2 * 1024 * 1024;

function appendLog(chunk) {
  try {
    fs.appendFileSync(LOG_PATH, chunk);
  } catch (_) {
    /* logging must never take the process down */
  }
}

function rotateLog() {
  try {
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > LOG_MAX_BYTES) {
      fs.renameSync(LOG_PATH, `${LOG_PATH}.1`);
    }
  } catch (_) {}
}

function supervise() {
  const { spawn } = require("child_process");
  rotateLog();
  let child = null;
  let stopping = false;
  let attempt = 0;

  const stop = (signal) => {
    if (stopping) return;
    stopping = true;
    appendLog(`[supervisor] ${new Date().toISOString()} received ${signal}, stopping child\n`);
    if (!child) return process.exit(0);
    try {
      child.kill("SIGTERM");
    } catch (_) {}
    setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch (_) {}
      process.exit(0);
    }, 4000);
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));

  const start = () => {
    attempt += 1;
    const line = `[supervisor] ${new Date().toISOString()} starting the bot (run ${attempt})\n`;
    process.stdout.write(line);
    appendLog(line);
    const startedAt = Date.now();
    child = spawn(process.execPath, [...process.execArgv, "index.js"], {
      cwd: __dirname,
      env: { ...process.env, BON_SUPERVISOR: "1" },
      stdio: ["inherit", "pipe", "pipe"],
    });
    const relay = (stream, out) =>
      stream.on("data", (chunk) => {
        out.write(chunk);
        appendLog(chunk);
      });
    relay(child.stdout, process.stdout);
    relay(child.stderr, process.stderr);

    child.on("error", (err) => {
      const text = `[supervisor] could not start the bot: ${err?.message || err}\n`;
      process.stderr.write(text);
      appendLog(text);
    });

    child.on("exit", (code, signal) => {
      const ranFor = Math.round((Date.now() - startedAt) / 1000);
      const text = `[supervisor] ${new Date().toISOString()} the bot exited (code=${code} signal=${signal}) after ${ranFor}s\n`;
      process.stdout.write(text);
      appendLog(text);
      if (stopping) return process.exit(0);
      // a crash loop should not hammer the host or WhatsApp
      setTimeout(start, ranFor < 20 ? 20000 : 5000);
    });
  };

  start();
}

function runBot() {
  require("./core/logbuffer").install();

  const { logger } = require("./config");
  const { boot } = require("./core/app");

  // keep-warm: the free-tier Postgres suspends its compute after a few idle
  // minutes, and the first command after that pays a multi-second wake-up.
  // A trivial query every few minutes keeps it running.
  if (process.env.DATABASE_URL) {
    const { sequelize, withDbRetry } = require("./core/db");
    const timer = setInterval(() => {
      // the retry also repairs the pool when the host suspended the database,
      // so the next real message does not land on a dead socket
      withDbRetry(() => sequelize.query("SELECT 1")).catch(() => {});
    }, 4 * 60 * 1000);
    if (timer.unref) timer.unref();
  }

  if (require.main === module) {
    boot().catch((error) => {
      console.error(`Fatal error in main execution: ${error.message}`, error);
      logger.fatal({ err: error }, `Fatal error in main execution`);
      process.exit(1);
    });
  }
}

if (process.env.BON_SUPERVISOR === "1") {
  runBot();
} else {
  supervise();
}
