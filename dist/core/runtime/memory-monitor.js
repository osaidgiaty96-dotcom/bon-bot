import { logger } from "../logger/index.js";
import { persistHeartbeat } from "./uptime.service.js";
export function startMemoryMonitor(opts = {}) {
    const threshold = opts.threshold ?? 1024 * 1024 * 1024;
    const interval = opts.interval ?? 30000;
    const sustainedSamples = Math.max(1, opts.sustainedSamples ?? 2);
    let aboveCount = 0;
    let triggered = false;
    const fmtMB = (bytes) => `${(bytes / 1024 / 1024).toFixed(0)} MB`;
    const timer = setInterval(async () => {
        if (triggered)
            return;
        const rss = process.memoryUsage().rss;
        if (rss < threshold) {
            if (aboveCount > 0)
                aboveCount = 0;
            return;
        }
        aboveCount++;
        logger.warn(`Memory usage ${fmtMB(rss)} ≥ ${fmtMB(threshold)} ` +
            `(${aboveCount}/${sustainedSamples} consecutive samples)`);
        if (aboveCount < sustainedSamples)
            return;
        triggered = true;
        logger.warn(`Memory threshold sustained — restarting process. ` +
            `Logical uptime will be preserved.`);
        persistHeartbeat();
        try {
            await opts.onBeforeRestart?.();
        }
        catch (err) {
            logger.error(`onBeforeRestart hook failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        process.exit(1);
    }, interval);
    timer.unref?.();
    return timer;
}
