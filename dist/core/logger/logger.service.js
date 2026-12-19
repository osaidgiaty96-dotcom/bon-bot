import clc from "cli-color";
import moment from "moment-timezone";
import { configService } from "../config/config.service.js";
let addDashboardLog = null;
export function setDashboardLogHandler(handler) {
    addDashboardLog = handler;
}
export var LogLevel;
(function (LogLevel) {
    LogLevel["STATUS"] = "STATUS";
    LogLevel["INFO"] = "INFO";
    LogLevel["WARN"] = "WARN";
    LogLevel["ERROR"] = "ERROR";
    LogLevel["EVAL"] = "EVAL";
    LogLevel["EXEC"] = "EXEC";
    LogLevel["CONNECT"] = "CONNECT";
    LogLevel["COMMAND"] = "CMDS";
    LogLevel["CHAT"] = "CHAT";
    LogLevel["MUTE"] = "MUTE";
})(LogLevel || (LogLevel = {}));
class LoggerService {
    constructor() {
        this.timezone = configService.get("timeZone") || "Asia/Jakarta";
        moment.tz.setDefault(this.timezone);
    }
    static getInstance() {
        if (!LoggerService.instance) {
            LoggerService.instance = new LoggerService();
        }
        return LoggerService.instance;
    }
    getTimestamp() {
        return moment().format("DD/MM HH:mm:ss");
    }
    ts() {
        return clc.blackBright(this.getTimestamp());
    }
    pill(label, bg) {
        return bg(` ${label} `);
    }
    formatMessage(level, message, secondaryMessage) {
        const ts = this.ts();
        const badge = this.getLevelBadge(level);
        const parts = [ts, badge, clc.whiteBright(message)];
        if (secondaryMessage)
            parts.push(clc.yellow(secondaryMessage));
        return parts.join(" ");
    }
    getLevelBadge(level) {
        switch (level) {
            case LogLevel.ERROR: return clc.bgRed.white.bold(" ERROR  ");
            case LogLevel.WARN: return clc.bgYellow.black.bold("  WARN  ");
            case LogLevel.EVAL:
            case LogLevel.EXEC: return clc.bgMagenta.white.bold(`  ${level}  `);
            case LogLevel.COMMAND: return clc.bgYellow.black.bold("  CMDS  ");
            case LogLevel.CHAT: return clc.bgCyan.black.bold("  CHAT  ");
            case LogLevel.MUTE: return clc.bgYellow.black.bold("  MUTE  ");
            case LogLevel.STATUS: return clc.bgYellow.black.bold(" STATUS ");
            case LogLevel.CONNECT: return clc.bgGreen.black.bold("  CONN  ");
            case LogLevel.INFO:
            default: return clc.bgBlue.black.bold("  INFO  ");
        }
    }
    status(message, statusCode) {
        console.log(this.formatMessage(LogLevel.STATUS, statusCode || "", message));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.STATUS, `${statusCode || ""} ${message}`);
        }
    }
    info(message) {
        console.log(this.formatMessage(LogLevel.INFO, message));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.INFO, message);
        }
    }
    warn(message) {
        console.log(this.formatMessage(LogLevel.WARN, message));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.WARN, message);
        }
    }
    error(message, error) {
        console.log(this.formatMessage(LogLevel.ERROR, message));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.ERROR, message, error instanceof Error ? { message: error.message, stack: error.stack } : error);
        }
    }
    eval(code) {
        const truncatedCode = code.replace(/\n/g, " ").slice(0, 50);
        console.log(this.formatMessage(LogLevel.EVAL, truncatedCode));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.EVAL, truncatedCode);
        }
    }
    exec(command) {
        const truncatedCommand = command.replace(/\n/g, " ").slice(0, 50);
        console.log(this.formatMessage(LogLevel.EXEC, truncatedCommand));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.EXEC, truncatedCommand);
        }
    }
    connect(message) {
        console.log(this.ts(), clc.bgGreen.black.bold("  CONN  "), clc.greenBright(message));
        if (addDashboardLog) {
            addDashboardLog(LogLevel.CONNECT, message);
        }
    }
    command(context) {
        const { pushName, groupName, commandName } = context;
        const where = groupName
            ? `${clc.magentaBright(pushName || "Unknown")} in ${clc.yellow(groupName)}`
            : clc.magentaBright(pushName || "Unknown");
        console.log(this.ts(), clc.bgYellow.black.bold("  CMDS  "), `${where} ${clc.blackBright("→")} ${clc.greenBright(commandName || "")}`);
        if (addDashboardLog) {
            addDashboardLog(LogLevel.COMMAND, `from ${pushName || "Unknown"}${groupName ? ` in ${groupName}` : ""} | ${commandName || ""}`, context);
        }
    }
    chat(context) {
        const { pushName, groupName, body } = context;
        const truncatedBody = body ? body.replace(/\n/g, " ").slice(0, 50) : "";
        const where = groupName
            ? `${clc.magentaBright(pushName || "Unknown")} in ${clc.yellow(groupName)}`
            : clc.magentaBright(pushName || "Unknown");
        console.log(this.ts(), clc.bgCyan.black.bold("  CHAT  "), `${where} ${clc.blackBright("│")} ${clc.whiteBright(truncatedBody)}`);
        if (addDashboardLog) {
            addDashboardLog(LogLevel.CHAT, `from ${pushName || "Unknown"}${groupName ? ` in ${groupName}` : ""} | ${truncatedBody}`, context);
        }
    }
    mute(context) {
        const { pushName, groupName, commandName } = context;
        console.log(this.ts(), clc.bgYellow.black.bold("  MUTE  "), `${clc.magentaBright(pushName || "Unknown")} in ${clc.yellow(groupName || "")} ${clc.blackBright("→")} ${clc.greenBright(commandName || "")}`);
        if (addDashboardLog) {
            addDashboardLog(LogLevel.MUTE, `from ${pushName || "Unknown"} in ${groupName || ""} | ${commandName || ""}`, context);
        }
    }
}
export const logger = LoggerService.getInstance();
