import "dotenv/config";
import Pino from "pino";
import util from "util";
const _origInfo = console.info.bind(console);
const _origWarn = console.warn.bind(console);
const _origError = console.error.bind(console);
const LIBSIGNAL_NOISE_PREFIXES = [
    "Closing session",
    "Closing open session",
    "Removing old closed session",
    "Decrypted message with closed session",
    "Failed to decrypt message with closed session",
    "Failed to decrypt message with any known session",
    "Session error:",
];
const isLibsignalNoise = (args) => typeof args[0] === "string" &&
    LIBSIGNAL_NOISE_PREFIXES.some((p) => args[0].startsWith(p));
console.info = (...args) => {
    if (isLibsignalNoise(args))
        return;
    _origInfo(...args);
};
console.warn = (...args) => {
    if (isLibsignalNoise(args))
        return;
    _origWarn(...args);
};
console.error = (...args) => {
    if (isLibsignalNoise(args))
        return;
    _origError(...args);
};
import { Client } from "../libs/client/client.js";
import { setClientInstance } from "../libs/client/instance.js";
import * as serialize from "../libs/serialize/index.js";
import { MessageHandler } from "../modules/handlers/message/index.js";
import { GroupUpdateHandler } from "../modules/handlers/group/index.js";
import { AntiCallHandler, AntiDeleteHandler, antiDeleteCache } from "../modules/handlers/settings/index.js";
import { logger } from "../core/logger/index.js";
import { configService } from "../core/config/index.js";
import { databaseService } from "../infrastructure/database/index.js";
import { warmupGiSupplement } from "../utils/scrapers/lookup/enka-gi.scraper.js";
import { initUptime, startMemoryMonitor } from "../core/runtime/index.js";
initUptime();
logger.connect("Initializing ChisatoBOT v2.0...");
try {
    const config = configService.getConfig();
    logger.connect("Configuration loaded successfully");
}
catch (error) {
    logger.error(`Configuration error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
    process.exit(1);
}
logger.connect("Connecting to database...");
(async () => {
    try {
        const messageHandler = new MessageHandler();
        const groupUpdateHandler = new GroupUpdateHandler();
        const antiCallHandler = new AntiCallHandler();
        const antiDeleteHandler = new AntiDeleteHandler();
        const Chisato = new Client({
            session: "multi",
            syncFullHistory: false,
            browser: ['BON BOT', 'Chrome', 'Chrome 114.0.5735.198'],
            logger: Pino({ level: "silent" }).child({ level: "silent" }),
        });
        setClientInstance(Chisato);
        await Chisato.connect();
        warmupGiSupplement()
            .then(() => logger.connect("Enka supplement cache ready"))
            .catch((err) => logger.warn(`Enka supplement warmup failed (non-fatal): ${err instanceof Error ? err.message : String(err)}`));
        Chisato.on("messages.upsert", async (message) => {
            try {
                if (!message?.message)
                    return;
                if (message.key.remoteJid === "status@broadcast")
                    return;
                if (message.key.remoteJid?.endsWith("@g.us") &&
                    !message.key.fromMe &&
                    !message.messageStubType &&
                    !message.message.protocolMessage &&
                    !message.message.reactionMessage &&
                    !message.message.pollUpdateMessage &&
                    !message.message.senderKeyDistributionMessage) {
                    const msg = message;
                    queueMicrotask(() => antiDeleteCache.put(msg));
                }
                const serialized = await serialize.message(Chisato, message);
                await messageHandler.handle(Chisato, serialized);
            }
            catch (error) {
                logger.error(`Message handling error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
            }
        });
        Chisato.on("group.update", async (update) => {
            try {
                const serialized = await serialize.group(update);
                await groupUpdateHandler.handle(Chisato, serialized);
            }
            catch (error) {
                logger.error(`Group update error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
            }
        });
        Chisato.on("group-participants.update", async (update) => {
            try {
                await groupUpdateHandler.handleParticipantsUpdate(Chisato, update);
            }
            catch (error) {
                logger.error(`Group participants update error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
            }
        });
        Chisato.on("call", async (call) => {
            try {
                await antiCallHandler.handle(Chisato, call);
            }
            catch (error) {
                logger.error(`Call handler error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
            }
        });
        Chisato.on("messages.revoke", async (revoke) => {
            try {
                await antiDeleteHandler.handle(Chisato, revoke);
            }
            catch (error) {
                logger.error(`Anti-delete handler error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
            }
        });
        process.on("SIGINT", async () => {
            logger.info("Shutting down gracefully...");
            await databaseService.disconnect();
            process.exit(0);
        });
        process.on("SIGTERM", async () => {
            logger.info("Shutting down gracefully...");
            await databaseService.disconnect();
            process.exit(0);
        });
        process.on("unhandledRejection", (reason, _promise) => {
            logger.error(`Unhandled Rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
        });
        process.on("uncaughtException", (error) => {
            logger.error(`Uncaught Exception: ${util.inspect(error)}`);
            logger.error(error.stack || "");
        });
        logger.connect("All event handlers registered successfully");
        startMemoryMonitor({
            threshold: 1024 * 1024 * 1024,
            interval: 30000,
            sustainedSamples: 2,
            onBeforeRestart: async () => {
                try {
                    await databaseService.disconnect();
                }
                catch { }
            },
        });
    }
    catch (error) {
        logger.error(`Initialization error: ${error instanceof Error ? util.inspect(error) : String(error)}`);
        process.exit(1);
    }
})();
