import { configService } from "../../../core/config/config.service.js";
import { formatExample } from "../../../utils/index.js";
export class CommandValidator {
    static async validateCommand(Chisato, message, context, command) {
        const config = configService.getConfig();
        if (configService.isMaintenance(command.name) && !context.isOwner) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, this command is currently under Maintenance!", message);
            return { valid: false, reason: "maintenance" };
        }
        if (command.limit && context.isLimit && config.settings.useLimit) {
            await Chisato.sendText(context.from, "Sorry, you've reached your limit today. Please try again tomorrow", message);
            return { valid: false, reason: "limit" };
        }
        if (command.example && context.args.length === 0) {
            const formattedExample = formatExample(command.example, {
                prefix: context.prefix,
                command: { name: command.name, alias: command.alias },
                botName: context.botName,
                pushName: context.pushName,
                context: context
            });
            await Chisato.sendText(context.from, formattedExample, message);
            return { valid: false, reason: "example_required" };
        }
        if (command.isOwner && !context.isOwner) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, This command can only be used by the Bot Owner!", message);
            return { valid: false, reason: "owner_only" };
        }
        if (command.isGroup && !context.isGroup) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, This command can only be used in Groups!", message);
            return { valid: false, reason: "group_only" };
        }
        if (command.isPrivate && context.isGroup) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, this command can only be used in private message!", message);
            return { valid: false, reason: "private_only" };
        }
        if (command.isPremium && !(context.isPremium || context.isTeam)) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, This command can only be used by Premium Users!", message);
            return { valid: false, reason: "premium_only" };
        }
        if (command.isGroupAdmin && !(context.isGroupAdmin || context.isTeam)) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, This command can only be used by Group Admins!", message);
            return { valid: false, reason: "admin_only" };
        }
        if (command.isGroupOwner && !(context.isGroupOwner || context.isTeam)) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, This command can only be used by Group Owner!", message);
            return { valid: false, reason: "owner_only" };
        }
        if (command.isBotAdmin && !context.isBotAdmin) {
            await Chisato.sendText(context.from, "*「 ! 」* Sorry, Bots are not Group Admins! Make Bot as Group Admin for command to work!", message);
            return { valid: false, reason: "bot_not_admin" };
        }
        return { valid: true };
    }
    static shouldSkipExecution(context, command) {
        if (context.isBlock || context.isBanned) {
            return true;
        }
        if (context.isMute &&
            command.name !== "unmute" &&
            !(context.isGroupAdmin || context.isOwner)) {
            return true;
        }
        return false;
    }
}
