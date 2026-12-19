// Keep the bot alive and leave evidence behind when something goes wrong.
//
// The free host does not restart a process that exits, so every exit is final
// unless a supervisor brings it back. start.sh runs the supervisor loop and
// sets BON_SUPERVISOR=1; when that is set this module may exit on purpose so
// the loop starts a clean process (fresh memory, fresh socket). Without a
// supervisor it only logs, so a local run never kills itself.

const TICK_MS = 60 * 1000;
const HEARTBEAT_EVERY = 15; // ticks -> 15 minutes
const HEAP_LIMIT_MB = 320; // --max-old-space-size is 384
const STALE_CONNECT_MS = 15 * 60 * 1000;
const STALE_RECONNECT_ATTEMPTS = 15;

let started = false;

function mb(bytes) {
  return Math.round(bytes / 1024 / 1024);
}

function log(line) {
  console.log(`[watchdog] ${new Date().toISOString()} ${line}`);
}

function exitFor(manager, code, reason) {
  log(`${reason} -> exiting with ${code} so the supervisor starts a clean process`);
  try {
    manager?.shutdown?.();
  } catch (_) {}
  setTimeout(() => process.exit(code), 1500);
}

function start(manager) {
  if (started) return;
  started = true;

  const supervised = process.env.BON_SUPERVISOR === "1";
  const bootAt = Date.now();
  let ticks = 0;
  let lastLoggedOutNote = 0;

  log(`watching every ${TICK_MS / 1000}s (supervisor=${supervised ? "yes" : "no"})`);

  const timer = setInterval(() => {
    ticks += 1;
    try {
      const mem = process.memoryUsage();
      const heapMB = mb(mem.heapUsed);
      const rssMB = mb(mem.rss);
      const bots = [...(manager?.bots?.values() || [])];
      const connected = bots.filter((b) => b.isConnected).length;
      const loggedOut = bots.length > 0 && bots.every((b) => b.loggedOut);

      if (ticks % HEARTBEAT_EVERY === 0) {
        log(
          `up ${Math.round(process.uptime() / 60)}m heap ${heapMB}MB rss ${rssMB}MB ` +
            `bots ${bots.length} connected ${connected} unhandledRejections ${require("./lifecycle").stats.unhandledRejections}`,
        );
      }

      if (heapMB > HEAP_LIMIT_MB) {
        if (supervised) exitFor(manager, 3, `heap ${heapMB}MB above ${HEAP_LIMIT_MB}MB`);
        else log(`heap ${heapMB}MB above ${HEAP_LIMIT_MB}MB (no supervisor, staying up)`);
        return;
      }

      if (bots.length === 0) return;

      if (loggedOut) {
        if (Date.now() - lastLoggedOutNote > 10 * 60 * 1000) {
          lastLoggedOutNote = Date.now();
          log("WhatsApp logged this device out; waiting for a new pairing (not restarting)");
        }
        return;
      }

      const lastOpen = Math.max(bootAt, ...bots.map((b) => Number(b.lastOpenAt) || 0));
      const attempts = Math.max(0, ...bots.map((b) => Number(b.reconnectAttempts) || 0));
      if (
        connected === 0 &&
        attempts >= STALE_RECONNECT_ATTEMPTS &&
        Date.now() - lastOpen > STALE_CONNECT_MS
      ) {
        if (supervised) exitFor(manager, 2, `not connected for ${Math.round((Date.now() - lastOpen) / 60000)}m after ${attempts} retries`);
        else log(`not connected after ${attempts} retries (no supervisor, staying up)`);
      }
    } catch (err) {
      console.error("[watchdog]", err?.message || err);
    }
  }, TICK_MS);

  if (timer.unref) timer.unref();
}

module.exports = { start };
