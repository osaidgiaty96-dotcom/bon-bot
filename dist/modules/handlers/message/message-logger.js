import { logger } from "../../../core/logger/logger.service.js";
export class MessageLogger {
    static logCommand(context, commandName) {
        if (context.isBlock || context.isBanned) {
            logger.command({
                pushName: context.pushName,
                groupName: context.groupName,
                commandName,
            });
            return;
        }
        if (context.isMute && commandName !== "unmute") {
            logger.mute({
                pushName: context.pushName,
                groupName: context.groupName,
                commandName,
            });
            return;
        }
        logger.command({
            pushName: context.pushName,
            groupName: context.groupName,
            commandName,
        });
    }
    static logChat(context) {
        if (context.body &&
            (context.body.startsWith(">> ") || context.body.startsWith("$ "))) {
            return;
        }
        logger.chat({
            pushName: context.pushName,
            groupName: context.groupName,
            body: context.body,
        });
    }
}
