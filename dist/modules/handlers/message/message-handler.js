import { configService } from "../../../core/config/config.service.js";
import { logger } from "../../../core/logger/logger.service.js";
import { MessageContextBuilder } from "./message-context.builder.js";
import { MessageLogger } from "./message-logger.js";
import { CommandValidator } from "./command-validator.js";
import { AfkHandler } from "./afk-handler.js";
import { EvalExecHandler } from "./eval-exec-handler.js";
import { SessionHandler } from "./session-handler.js";
import { commands, aliasIndex, cooldowns } from "../../../libs/index.js";
import { calculateXPReward, getRankInfo } from "../../../utils/leveling.js";
import { Group as GroupDatabase, User as UserDatabase, } from "../../../libs/database/index.js";
import { AntiLinkHandler, AntiBotMessageHandler } from "../settings/index.js";
import { StringUtils } from "../../../utils/core/string-utils.js";
import { formatExample } from "../../../utils/index.js";
import { resolveToPnJid } from "../../../utils/jid-resolver.js";
export class MessageHandler {
    constructor() {
        this.Database = {
            Group: new GroupDatabase(),
            User: new UserDatabase(),
        };
        this.antiLinkHandler = new AntiLinkHandler();
        this.antiBotMessageHandler = new AntiBotMessageHandler();
    }
    async handle(Chisato, message) {
        try {
            const config = configService.getConfig();
            if (config.settings.autoReadStatus &&
                message.key.remoteJid === "status@broadcast" &&
                Chisato.readMessages) {
                await Chisato.readMessages([message.key]);
            }
            if (message.key.remoteJid === "status@broadcast")
                return;
            if (!message.type || message.type === "protocolMessage")
                return;
            if (!message.fromMe && config.settings.selfbot)
                return;
            if (config.settings.autoReadMessage && Chisato.readMessages) {
                await Chisato.readMessages([message.key]);
            }
            const context = await MessageContextBuilder.build(Chisato, message, config, this.Database);
            if (!context)
                return;
            if (!message.fromMe &&
                !context.isGroup &&
                message.body &&
                /^\s*\d{4,8}\s*$/.test(message.body)) {
                const candidates = new Set();
                for (const j of [context.sender, message.sender, message.from]) {
                    if (j)
                        candidates.add(String(j));
                }
                try {
                    const [pnSender, pnFrom] = await Promise.all([
                        resolveToPnJid(Chisato, message.sender),
                        resolveToPnJid(Chisato, message.from),
                    ]);
                    if (pnSender)
                        candidates.add(pnSender);
                    if (pnFrom)
                        candidates.add(pnFrom);
                }
                catch { }
            }
            const command = context.cmd
                ? (commands.get(context.cmd) ?? aliasIndex.get(context.cmd) ?? null)
                : null;
            if (!message.fromMe &&
                !context.isTeam &&
                config.settings.selfbot &&
                message.body &&
                !message.body.startsWith(config.prefix + "mode")) {
                await AfkHandler.handle(Chisato, context, message, this.Database);
            }
            else {
                await this.checkPremiumExpiry(Chisato, context, message);
                if (await EvalExecHandler.handle(Chisato, context, message)) {
                    return;
                }
                if (await SessionHandler.handle(Chisato, message, context)) {
                    return;
                }
                if (command) {
                    MessageLogger.logCommand(context, command.name);
                }
                else if (!message.fromMe) {
                    MessageLogger.logChat(context);
                }
                if (command) {
                    await this.handleCommand(Chisato, message, context, command);
                }
                else if (context.cmd && config.settings.autoCorrect) {
                    await this.suggestSimilarCommands(Chisato, message, context);
                }
                await Promise.all([
                    AfkHandler.handle(Chisato, context, message, this.Database),
                    this.handleGroupSettings(Chisato, message, context),
                ]);
            }
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (errorMessage.includes('rate-overlimit')) {
                return;
            }
            logger.error(`Message handler error: ${errorMessage}`);
        }
    }
    async checkPremiumExpiry(Chisato, context, message) {
        if (context.userMetadata.role === "premium" &&
            context.userMetadata.expired < Date.now()) {
            await Chisato.sendText(context.sender, "Your premium has expired!", message);
            await this.Database.User.update(context.sender, {
                role: "free",
                expired: 0,
            });
        }
    }
    async handleCommand(Chisato, message, context, command) {
        const config = configService.getConfig();
        if (CommandValidator.shouldSkipExecution(context, command)) {
            return;
        }
        if (/^-[Hh](elp)?$/.test(context.args[0])) {
            await this.sendCommandHelp(Chisato, context, command, message);
            return;
        }
        if (/^-[Mm](aintenance)?$/.test(context.args[0]) && context.isOwner) {
            await this.toggleMaintenance(Chisato, context, command, message);
            return;
        }
        const validation = await CommandValidator.validateCommand(Chisato, message, context, command);
        if (!validation.valid) {
            return;
        }
        if (this.checkCooldown(Chisato, context, command, message)) {
            return;
        }
        if (typeof command.run === "function") {
            await command.run({
                Chisato,
                prefix: context.prefix,
                command,
                arg: context.arg,
                args: context.args,
                query: context.query,
                body: context.body,
                from: context.from,
                sender: context.sender,
                message,
                blockList: context.blockList,
                botNumber: context.botNumber,
                botName: context.botName,
                isOwner: context.isOwner,
                isGroup: context.isGroup,
                isGroupAdmin: context.isGroupAdmin,
                isGroupOwner: context.isGroupOwner,
                isBotAdmin: context.isBotAdmin,
                Database: this.Database,
                groupName: context.groupName,
                groupDescription: context.groupDescription,
                groupParticipants: context.groupParticipants,
                groupAdmins: context.groupAdmins,
                groupMetadata: context.groupMetadata,
                groupSettingData: context.groupSettingData,
                userMetadata: context.userMetadata,
            });
            if (command.name === "adminpanel") {
                SessionHandler.trackAdminPanelCall(context.sender);
            }
            try {
                if (message.fromMe)
                    return;
                const xpReward = calculateXPReward(command.category, context.isPremium);
                const result = await this.Database.User.addXP(context.sender, xpReward, command.name);
                if (result.leveledUp && result.newLevel) {
                    const rankInfo = getRankInfo(result.newLevel);
                    await Chisato.sendText(context.from, `🎉 *LEVEL UP!*\n\n` +
                        `${rankInfo.emoji} Congratulations! You've reached Level ${result.newLevel}\n` +
                        `Rank: ${rankInfo.rank}\n\n` +
                        `Keep using commands to level up more!`, message);
                }
            }
            catch (error) {
                logger.error(`XP tracking error: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        if (context.userMetadata.role !== "premium" &&
            !context.isTeam &&
            config.settings.useLimit &&
            command.limit) {
            await this.Database.User.update(context.sender, {
                limit: context.userMetadata.limit - 1,
            });
        }
        if (config.settings.useCooldown &&
            command.cooldown &&
            !context.isPremium &&
            !context.isOwner) {
            cooldowns.set(context.sender + command.name, Date.now());
            setTimeout(() => cooldowns.delete(context.sender + command.name), command.cooldown * 1000);
        }
    }
    checkCooldown(Chisato, context, command, message) {
        const config = configService.getConfig();
        if (!config.settings.useCooldown || !command.cooldown) {
            return false;
        }
        if (command.interactiveSelection && context.query?.includes("|")) {
            return false;
        }
        if (cooldowns.has(context.sender + command.name)) {
            const remaining = (Date.now() - cooldowns.get(context.sender + command.name)) /
                1000;
            Chisato.sendText(context.from, `Sorry, please wait ${remaining.toFixed(1)} seconds to use this command again`, message);
            return true;
        }
        return false;
    }
    async sendCommandHelp(Chisato, context, command, message) {
        const config = configService.getConfig();
        let str = `*「 HELPER 」*\n\n` +
            `• Name : ${command.name}\n` +
            `• Alias : ${command.alias
                .map((e) => e.toString())
                .join(", ")}\n` +
            `• Category : ${command.category}\n` +
            `• Description : ${command.description}\n`;
        if (configService.isMaintenance(command.name)) {
            str += `• Maintenance : true\n`;
        }
        if (command.usage) {
            str += `• Usage : ${command.usage}\n`;
        }
        if (command.example) {
            const formattedExample = formatExample(command.example, {
                prefix: context.prefix,
                command: { name: command.name, alias: command.alias },
                botName: context.botName,
                pushName: context.pushName,
                context: context
            });
            str += `• Example : \n${formattedExample}`;
        }
        await Chisato.sendText(context.from, str, message);
    }
    async toggleMaintenance(Chisato, context, command, message) {
        if (configService.isMaintenance(command.name)) {
            configService.removeMaintenance(command.name);
            await Chisato.sendText(context.from, `*「 MAINTENANCE 」*\n\n${command.name} is now Online!`, message);
        }
        else {
            configService.addMaintenance(command.name);
            await Chisato.sendText(context.from, `*「 MAINTENANCE 」*\n\n${command.name} is now Maintenance!`, message);
        }
    }
    async suggestSimilarCommands(Chisato, message, context) {
        const allCommands = [];
        commands.forEach((cmd) => {
            allCommands.push(cmd.name);
            if (cmd.alias && cmd.alias.length > 0) {
                allCommands.push(...cmd.alias);
            }
        });
        const similar = StringUtils.findSimilar(context.cmd.toLowerCase(), allCommands, 60, 3);
        if (similar.length > 0) {
            let suggestionText = `*「 AUTO CORRECT 」*\n\n`;
            suggestionText += `• Command *${context.cmd}* not found.\n`;
            suggestionText += `└ *Did you mean:*\n`;
            similar.forEach((item, index) => {
                suggestionText += `${index + 1}. ${context.prefix}${item.text} (${item.similarity.toFixed(0)}% match)\n`;
            });
            suggestionText += `\n💡 Type ${context.prefix}menu to see all commands`;
            await Chisato.sendText(context.from, suggestionText, message);
        }
    }
    async handleGroupSettings(Chisato, message, context) {
        if (!context.isGroup || !context.isBotAdmin)
            return;
        await this.antiLinkHandler.handle(Chisato, message, context.isOwner, context.isGroupAdmin);
        await this.antiBotMessageHandler.handle(Chisato, message, context.isOwner, context.isGroupAdmin);
    }
}
