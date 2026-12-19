import { Database } from "../index.js";
import { configService } from "../../core/config/config.service.js";
export class User {
    constructor() {
        this.upsert = (Chisato, userId, pushName) => new Promise(async (resolve, reject) => {
            try {
                if (await this.get(userId, pushName))
                    return;
                const isTeam = this.config.teamNumber.includes(userId.split("@")[0]);
                if (!userId)
                    return;
                const metadata = await Database.user.upsert({
                    where: { userId },
                    create: {
                        userId,
                        limit: isTeam ? 0 : this.config.limit.command,
                        role: isTeam ? "premium" : "free",
                        afk: {
                            status: false,
                            reason: "",
                            since: 0,
                        },
                        level: {
                            level: 1,
                            xp: 0,
                            totalXp: 0,
                        },
                        stats: {
                            totalCommands: 0,
                            commandsUsed: [],
                            lastCommandTime: 0,
                            joinedAt: Math.floor(Date.now() / 1000),
                        },
                    },
                    update: {
                        userId,
                        limit: isTeam ? 0 : this.config.limit.command,
                        role: isTeam ? "premium" : "free",
                        afk: {
                            status: false,
                            reason: "",
                            since: 0,
                        },
                    },
                });
                Chisato.logger.info(`Added New User ${userId}`);
                resolve(metadata);
            }
            catch (err) {
                reject(err);
            }
        });
        this.get = (userId, pushName) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.user.findUnique({
                    where: { userId },
                });
                if (metadata?.name !== pushName && pushName) {
                    this.update(userId, { name: pushName }).catch(() => { });
                }
                resolve(metadata);
            }
            catch (err) {
                resolve(null);
            }
        });
        this.getAll = () => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.user.findMany();
                resolve(metadata);
            }
            catch (err) {
                resolve([]);
            }
        });
        this.update = (userId, data) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.user.update({
                    where: { userId },
                    data: { ...data },
                });
                resolve(metadata);
            }
            catch (err) {
                reject(err);
            }
        });
        this.delete = (userId) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.user.delete({
                    where: { userId },
                });
                resolve(metadata);
            }
            catch (err) {
                reject(err);
            }
        });
        this.size = () => new Promise(async (resolve, reject) => {
            try {
                const user = await Database.user.count();
                resolve(user);
            }
            catch (err) {
                reject(err);
            }
        });
    }
    get config() { return configService.getConfig(); }
}
