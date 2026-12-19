import fs from "fs";
import path from "path";
import { logger } from "../../core/logger/logger.service.js";
import { configService } from "../../core/config/config.service.js";
class CommandLoader {
    constructor() {
        this.commandsCache = new Map();
        this.commandPaths = new Map();
        this.aliasMap = new Map();
        this.watchingFiles = new Set();
        this.scanCommands();
    }
    static getInstance() {
        if (!CommandLoader.instance) {
            CommandLoader.instance = new CommandLoader();
        }
        return CommandLoader.instance;
    }
    scanCommands() {
        const commandsDir = path.join(process.cwd(), "dist", "commands");
        if (!fs.existsSync(commandsDir)) {
            logger.error("Commands directory not found");
            return;
        }
        const categories = fs.readdirSync(commandsDir);
        let totalCommands = 0;
        for (const category of categories) {
            const categoryPath = path.join(commandsDir, category);
            const stat = fs.statSync(categoryPath);
            if (!stat.isDirectory())
                continue;
            const files = fs
                .readdirSync(categoryPath)
                .filter((f) => f.endsWith(".js"));
            for (const file of files) {
                const filePath = path.join(categoryPath, file);
                const commandName = file.replace(".js", "");
                this.commandPaths.set(commandName, filePath);
                totalCommands++;
            }
        }
        logger.connect(`Indexed ${totalCommands} commands (lazy loading enabled)`);
    }
    async getCommand(name) {
        const actualName = this.aliasMap.get(name) || name;
        const cached = this.commandsCache.get(actualName);
        if (cached) {
            const override = configService.getCommandOverride(actualName);
            return override ? { ...cached.command, ...override } : cached.command;
        }
        const filePath = this.commandPaths.get(actualName);
        if (!filePath) {
            return null;
        }
        try {
            delete require.cache[require.resolve(filePath)];
            const commandModule = await import(filePath);
            const command = commandModule.default;
            const stats = fs.statSync(filePath);
            this.commandsCache.set(actualName, {
                command,
                lastModified: stats.mtimeMs,
            });
            if (command.alias) {
                for (const alias of command.alias) {
                    this.aliasMap.set(alias.toLowerCase(), actualName);
                }
            }
            if (!this.watchingFiles.has(filePath)) {
                this.watchFile(filePath, actualName);
            }
            const override = configService.getCommandOverride(actualName);
            return override ? { ...command, ...override } : command;
        }
        catch (error) {
            logger.error(`Failed to load command ${actualName}: ${error instanceof Error ? error.message : String(error)}`);
            return null;
        }
    }
    watchFile(filePath, commandName) {
        this.watchingFiles.add(filePath);
        fs.watch(filePath, async (eventType) => {
            if (eventType === "change") {
                logger.info(`Command ${commandName} updated, reloading...`);
                this.commandsCache.delete(commandName);
                for (const [alias, name] of this.aliasMap.entries()) {
                    if (name === commandName) {
                        this.aliasMap.delete(alias);
                    }
                }
            }
        });
    }
    async getAllCommands() {
        const commands = [];
        for (const [name] of this.commandPaths) {
            const command = await this.getCommand(name);
            if (command) {
                commands.push(command);
            }
        }
        return commands;
    }
    async getCategories() {
        const categories = new Map();
        const allCommands = await this.getAllCommands();
        for (const command of allCommands) {
            const category = command.category || "other";
            if (!categories.has(category)) {
                categories.set(category, []);
            }
            categories.get(category).push(command);
        }
        return categories;
    }
    getStats() {
        const cached = this.commandsCache.size;
        const total = this.commandPaths.size;
        const hitRate = total > 0 ? ((cached / total) * 100).toFixed(2) : "0.00";
        return { cached, total, hitRate: `${hitRate}%` };
    }
    clearCache() {
        this.commandsCache.clear();
        this.aliasMap.clear();
        logger.info("Command cache cleared");
    }
    async preloadCommands(commandNames) {
        logger.info(`Preloading ${commandNames.length} commands...`);
        await Promise.all(commandNames.map((name) => this.getCommand(name)));
        logger.connect("Command preload completed");
    }
}
export const commandLoader = CommandLoader.getInstance();
