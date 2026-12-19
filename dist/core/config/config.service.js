import fs from "fs";
import path from "path";
class ConfigService {
    constructor() {
        this.configPath = path.join(process.cwd(), "config.json");
        this.loadConfig();
    }
    static getInstance() {
        if (!ConfigService.instance) {
            ConfigService.instance = new ConfigService();
        }
        return ConfigService.instance;
    }
    loadConfig() {
        try {
            const configData = fs.readFileSync(this.configPath, "utf-8");
            this.config = JSON.parse(configData);
            this.validateConfig();
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            throw new Error(`Failed to load config: ${errorMessage}`);
        }
    }
    validateConfig() {
        if (!this.config.prefix) {
            throw new Error("Config validation failed: prefix is required");
        }
        if (!this.config.timeZone) {
            throw new Error("Config validation failed: timeZone is required");
        }
        if (!this.config.commandOverrides) {
            this.config.commandOverrides = {};
        }
    }
    getConfig() {
        return this.config;
    }
    get(key) {
        return this.config[key];
    }
    updateConfig(updates) {
        this.config = { ...this.config, ...updates };
        this.saveConfig();
    }
    addMaintenance(commandName) {
        if (!this.config.maintenance.includes(commandName)) {
            this.config.maintenance.push(commandName);
            this.saveConfig();
        }
    }
    removeMaintenance(commandName) {
        const index = this.config.maintenance.indexOf(commandName);
        if (index !== -1) {
            this.config.maintenance.splice(index, 1);
            this.saveConfig();
        }
    }
    isMaintenance(commandName) {
        return this.config.maintenance.includes(commandName);
    }
    getCommandOverride(name) {
        return this.config.commandOverrides?.[name];
    }
    setCommandOverride(name, override) {
        if (!this.config.commandOverrides)
            this.config.commandOverrides = {};
        this.config.commandOverrides[name] = { ...this.config.commandOverrides[name], ...override };
        this.saveConfig();
    }
    clearCommandOverride(name) {
        if (this.config.commandOverrides) {
            delete this.config.commandOverrides[name];
            this.saveConfig();
        }
    }
    getAllCommandOverrides() {
        return this.config.commandOverrides || {};
    }
    updateSettings(updates) {
        this.config.settings = { ...this.config.settings, ...updates };
        this.saveConfig();
    }
    saveConfig() {
        try {
            fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 4));
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            throw new Error(`Failed to save config: ${errorMessage}`);
        }
    }
    reload() {
        this.loadConfig();
    }
}
export const configService = ConfigService.getInstance();
