// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const http = require("http");
const lifecycle = require("./lifecycle");
const config = require("../config");
const { SESSION, logger } = config;
const { initializeDatabase } = require("./database");
const commandNumbers = require("./plugins/numbers");
const { BotManager } = require("./session/manager");
const { getQueueLength } = require("./store");
const { handleRoute, keyWarning } = require("./http-routes");
const {
  ensureTempDir,
  TEMP_DIR,
  loadBaileys,
  initializeKickBot,
  cleanupKickBot,
  startTempSweeper,
} = require("./helpers");

// bot.log stopped receiving lines after some restarts, which left the newest
// failures invisible. This keeps the last lines in memory, independent of the
// supervisor, so /selftest/log can always show what just happened.
const RECENT_LINES = [];
const RECENT_LIMIT = 600;
function remember(line) {
  const stamp = new Date().toISOString().slice(11, 19);
  RECENT_LINES.push(`${stamp} ${line}`.slice(0, 400));
  if (RECENT_LINES.length > RECENT_LIMIT) RECENT_LINES.splice(0, RECENT_LINES.length - RECENT_LIMIT);
}
function teeConsole() {
  for (const method of ["log", "error", "warn"]) {
    const original = console[method].bind(console);
    console[method] = (...args) => {
      try {
        remember(args.map((a) => (typeof a === "string" ? a : a instanceof Error ? a.stack || a.message : JSON.stringify(a))).join(" "));
      } catch (_) {}
      original(...args);
    };
  }
}

const toMB = (bytes) => Math.round(bytes / 1024 / 1024);

// which build is actually running: the deploy path is checked against this
const BUILD = "2026-12-19 19:22 fast-path";

function buildStatus(manager) {
  const mem = process.memoryUsage();
  return {
    // session ids are backend keys: never publish them
    sessions: [...(manager?.bots?.values() || [])].map((bot, i) => ({
      session: i + 1,
      connected: Boolean(bot.isConnected),
      lastOpenAt: bot.lastOpenAt ? new Date(bot.lastOpenAt).toISOString() : null,
      reconnectAttempts: bot.reconnectAttempts,
      loggedOut: Boolean(bot.loggedOut),
      stopReason: bot.stopReason || null,
    })),
    build: BUILD,
    uptimeSec: Math.round(process.uptime()),
    rssMB: toMB(mem.rss),
    heapUsedMB: toMB(mem.heapUsed),
    unhandledRejections: lifecycle.stats.unhandledRejections,
    messageQueue: getQueueLength(),
  };
}

// Temporary: run the .pin path exactly as the handler does, from the host itself,
// and report how long each stage took. It sends no WhatsApp message; it exists so
// the timing can be measured instead of guessed. Removed once verified.
let pinSelftestBusy = false;
async function runPinSelftest(query, manager, sendToSelf = false, sendToGroup = false, testCarousel = false) {
  if (!query) return { error: "q is required" };
  if (pinSelftestBusy) return { error: "busy" };
  pinSelftestBusy = true;
  const started = Date.now();
  try {
    const { gis } = require("../plugins/utils/gis");
    const { withTimeout, collectImages } = require("./net");
    const Lang = require("../plugins/utils/lang").getString("social");
    const isJpegOrPng = (buf) =>
      buf && buf.length > 3 && ["ffd8ff", "89504e"].includes(buf.subarray(0, 3).toString("hex"));
    const result = { query, searchMs: 0, found: 0, collectMs: 0, picked: 0, totalMs: 0, reply: "" };
    let found = [];
    let slow = false;
    const tSearch = Date.now();
    try {
      found = await withTimeout(gis(query, 30), 20000, "[pin] search");
    } catch (error) {
      slow = /timed out/i.test(String(error.message));
      result.searchError = error.message;
    }
    result.searchMs = Date.now() - tSearch;
    result.found = Array.isArray(found) ? found.length : 0;
    if (!result.found) {
      const none = String(Lang.PIN10_NONE || "").replace("{query}", query);
      result.reply = slow ? String(Lang.PIN10_SLOW || none) : none;
      result.totalMs = Date.now() - started;
      return result;
    }
    const tCollect = Date.now();
    const picked = await collectImages(found, 10, {
      deadlineMs: 25000,
      perImageMs: 8000,
      concurrency: 5,
      validate: isJpegOrPng,
    });
    result.collectMs = Date.now() - tCollect;
    result.picked = picked.length;
    result.reply = picked.length ? `album of ${picked.length}` : String(Lang.PIN10_NONE || "none");
    if ((sendToSelf || sendToGroup) && picked.length) {
      // the real send path, to the bot's own chat: upload + relay, timed
      const bot = [...(manager?.bots?.values() || [])].find((b) => b.isConnected && b.sock?.user);
      if (!bot) {
        result.send = "no connected session";
      } else {
        const self = String(bot.sock.user.id || "").split(":")[0] + "@s.whatsapp.net";
        const tSend = Date.now();
        try {
          if (!sendToSelf) throw new Error("skipped");
          await withTimeout(
            bot.sock.sendMessage(self, { image: picked[0].buffer, caption: `[selftest] .pin ${query}` }),
            30000,
            "[pin] single",
          );
          result.singleSent = true;
        } catch (error) {
          result.singleError = error.message;
        }
        result.singleMs = Date.now() - tSend;
        if (sendToGroup) {
          // the failing case: a real group, the way he uses .pin
          try {
            const groups = await withTimeout(bot.sock.groupFetchAllParticipating(), 20000, "[pin] groups");
            const jids = Object.keys(groups || {});
            const target =
              jids.find((j) => /bon/i.test(String(groups[j]?.subject || ""))) || jids[0];
            result.group = groups?.[target]?.subject || target;
            if (testCarousel) {
              const ui = require("../core/ui");
              const tCar = Date.now();
              try {
                await withTimeout(
                  ui.sendCarousel(
                    bot.sock,
                    target,
                    {
                      body: `[selftest] ${query}`,
                      footer: "",
                      cards: picked.slice(0, 3).map((p, i) => ({
                        image: p.buffer,
                        body: `${i + 1} / 3`,
                        buttonText: "اختار",
                        id: ".pinpick 1",
                      })),
                    },
                    { quoted: null },
                  ),
                  25000,
                  "[pin] group carousel",
                );
                result.groupCarousel = true;
              } catch (error) {
                result.groupCarouselError = error.message;
              }
              result.groupCarouselMs = Date.now() - tCar;
            }
            const tAlbum = Date.now();
            try {
              await withTimeout(
                bot.sock.albumMessage(target, picked.slice(0, 2).map((p) => ({ image: p.buffer })), undefined),
                30000,
                "[pin] group album",
              );
              result.groupAlbum = true;
            } catch (error) {
              result.groupAlbumError = error.message;
            }
            result.groupAlbumMs = Date.now() - tAlbum;
            const tOne = Date.now();
            try {
              await withTimeout(bot.sock.sendMessage(target, { image: picked[0].buffer }), 20000, "[pin] group image");
              result.groupImage = true;
            } catch (error) {
              result.groupImageError = error.message;
            }
            result.groupImageMs = Date.now() - tOne;
          } catch (error) {
            result.groupError = error.message;
          }
        }
        if (picked.length > 1) {
          const tAlbum = Date.now();
          try {
            await withTimeout(
              bot.sock.albumMessage(
                self,
                picked.slice(0, 3).map((p) => ({ image: p.buffer })),
                undefined,
              ),
              30000,
              "[pin] album",
            );
            result.albumSent = true;
          } catch (error) {
            result.albumError = error.message;
          }
          result.albumMs = Date.now() - tAlbum;
        }
      }
    }
    result.totalMs = Date.now() - started;
    return result;
  } catch (error) {
    return { query, error: error.message, totalMs: Date.now() - started };
  } finally {
    pinSelftestBusy = false;
  }
}

function createServer(manager) {
  return http.createServer((req, res) => {
    const path = (req.url || "").split("?")[0];
    if (path === "/health") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("OK");
    } else if (path === "/selftest/recent") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ lines: RECENT_LINES.slice(-300) }));
    } else if (path === "/selftest/number") {
      // what .<n> would resolve to, straight from the frozen map
      const params = new URL(req.url, "http://localhost").searchParams;
      const n = params.get("n") || "12";
      const sample = params.get("sample") === "1";
      const out = { n, name: commandNumbers.nameForNumber(n) };
      if (sample) {
        out.first = [1, 2, 3, 10, 12, 50, 100].map((i) => [i, commandNumbers.nameForNumber(i)]);
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(out));
    } else if (path === "/selftest/log") {
      // the last lines of bot.log, so a failing send can be read from the host
      try {
        const fs = require("fs");
        const path_ = require("path").join(__dirname, "..", "bot.log");
        const n = Math.min(Number(new URL(req.url, "http://localhost").searchParams.get("n") || 200) || 200, 500);
        const text = fs.existsSync(path_) ? fs.readFileSync(path_, "utf8") : "";
        const lines = text.split("\n").filter(Boolean).slice(-n);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ lines }));
      } catch (error) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: error.message }));
      }
    } else if (path === "/selftest/pin") {
      const params = new URL(req.url, "http://localhost").searchParams;
      const q = params.get("q") || "";
      runPinSelftest(q, manager, params.get("send") === "1", params.get("group") === "1", params.get("carousel") === "1")
        .then((out) => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(out));
        })
        .catch((error) => {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: error.message }));
        });
    } else if (path === "/status") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(buildStatus(manager)));
    } else if (path === "/admin" || path.startsWith("/admin/")) {
      require("../plugins/admin-page")
        .serve(req, res)
        .catch((error) => {
          console.error("[admin] page failed:", error.message);
          if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("خطأ في الصفحة");
        });
    } else if (!handleRoute(req, res, manager)) {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("BON BOT is running!");
    }
  });
}

const CLOSE_GRACE_MS = 1000;

async function closeServer(server) {
  if (!server?.listening) return;
  const timer = setTimeout(() => server.closeAllConnections(), CLOSE_GRACE_MS);
  await new Promise((resolve) => server.close(resolve));
  clearTimeout(timer);
}

async function boot() {
  lifecycle.install();
  teeConsole();

  ensureTempDir();
  startTempSweeper();
  logger.info(`Created temporary directory at ${TEMP_DIR}`);
  console.log(`BON BOT v${require("../package.json").version}`);
  console.log(`- Configured sessions: ${SESSION.join(", ")}\n- For multiple sessions, set SESSION=session1,session2,session3`);
  logger.info(`Configured sessions: ${SESSION.join(", ")}`);
  if (SESSION.length === 0) {
    const warnMsg =
      "⚠️ No sessions configured. Please set SESSION environment variable.";
    console.warn(warnMsg);
    logger.warn(warnMsg);
    return null;
  }

  const platform = require("./platform").current();
  if (!process.env.DATABASE_URL && platform.name !== "local") {
    console.warn(
      "\n⚠️  DATABASE_URL is not set on " + platform.label + ".\n" +
      "    The WhatsApp login lives in the database. Without it the session is kept on local disk,\n" +
      "    which this host wipes on every deploy, so the bot will ask for a new pairing code each time.\n"
    );
    logger.warn("DATABASE_URL missing on " + platform.label + ": the login will not survive a redeploy");
  }

  try {
    await initializeDatabase();
    console.log("- Database initialized");
    logger.info("Database initialized successfully.");
  } catch (dbError) {
    console.error(
      "🚫 Failed to initialize database or load configuration. Bot cannot start.",
      dbError
    );
    logger.fatal(
      { err: dbError },
      "🚫 Failed to initialize database or load configuration. Bot cannot start."
    );
    throw dbError;
  }

  await require("./schedulers").updateBeforeConnect();
  await require("./session/start-message").recordStartedVersion();

  await loadBaileys();
  await require("./handler").ready;

  // now the commands exist: freeze their numbers in the database
  try {
    const count = await commandNumbers.load();
    console.log(`- Command numbers ready (${count})`);
  } catch (error) {
    console.error("[numbers] failed to prepare the command numbers:", error.message);
  }

  const manager = new BotManager();
  // the control page reads connection state from here
  global.__bonBotManager = manager;
  let server = null;
  // first, so no page runs while the database closes
  lifecycle.onShutdown(() => closeServer(server));
  lifecycle.onShutdown(() => cleanupKickBot());
  lifecycle.onShutdown(() => manager.shutdown());

  await manager.initializeBots();
  console.log("- Bot initialization complete.");
  logger.info("Bot initialization complete");

  if (process.env.USE_SERVER !== "false") {
    const PORT = process.env.PORT || 3000;
    server = createServer(manager);
    server.listen(PORT, () => {
      logger.info(`Web server listening on port ${PORT}`);
    });
    const warning = keyWarning();
    if (warning) console.warn(`⚠️ ${warning}`);
  }

  initializeKickBot();
  require("./watchdog").start(manager);
  return { manager, server };
}

module.exports = { boot, createServer, buildStatus };
