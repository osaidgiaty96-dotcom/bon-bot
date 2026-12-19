import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
const STATE_PATH = resolve(process.cwd(), "temp/.bot-uptime.json");
const HEARTBEAT_INTERVAL_MS = 30000;
const STALE_THRESHOLD_MS = 5 * 60000;
let logicalStart = Date.now();
let heartbeatTimer = null;
function readState() {
    if (!existsSync(STATE_PATH))
        return null;
    try {
        const j = JSON.parse(readFileSync(STATE_PATH, "utf-8"));
        if (typeof j?.startedAt === "number" && typeof j?.heartbeatAt === "number") {
            return j;
        }
    }
    catch { }
    return null;
}
function writeState(state) {
    try {
        mkdirSync(dirname(STATE_PATH), { recursive: true });
        writeFileSync(STATE_PATH, JSON.stringify(state), "utf-8");
    }
    catch { }
}
export function initUptime() {
    const prior = readState();
    const now = Date.now();
    if (prior && now - prior.heartbeatAt <= STALE_THRESHOLD_MS) {
        logicalStart = prior.startedAt;
    }
    else {
        logicalStart = now;
    }
    writeState({ startedAt: logicalStart, heartbeatAt: now });
    if (heartbeatTimer)
        clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
        writeState({ startedAt: logicalStart, heartbeatAt: Date.now() });
    }, HEARTBEAT_INTERVAL_MS);
    heartbeatTimer.unref?.();
}
export function getLogicalStart() {
    return logicalStart;
}
export function getLogicalUptimeSeconds() {
    return Math.max(0, (Date.now() - logicalStart) / 1000);
}
export function persistHeartbeat() {
    writeState({ startedAt: logicalStart, heartbeatAt: Date.now() });
}
