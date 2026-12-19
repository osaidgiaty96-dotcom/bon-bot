import { databaseService } from "../../infrastructure/database/database.service.js";
import { configService } from "../../core/config/config.service.js";
import { logger } from "../../core/logger/logger.service.js";
export class User {
    constructor() {
        this.upsert = async (Chisato, userId, pushName) => {
            try {
                const existing = await databaseService.getUser(userId);
                if (existing)
                    return existing;
                const config = configService.getConfig();
                const isTeam = config.teamNumber.includes(userId.split("@")[0]);
                const user = await databaseService.upsertUser(userId, pushName);
                if (isTeam) {
                    await databaseService.updateUser(userId, {
                        role: "premium",
                        limit: 0,
                    });
                }
                logger.info(`Added new user: ${userId}`);
                return user;
            }
            catch (error) {
                logger.error(`User upsert error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.get = async (userId, pushName) => {
            try {
                const user = await databaseService.getUser(userId);
                if (user && pushName && user.name !== pushName) {
                    await databaseService.updateUser(userId, { name: pushName });
                }
                return user;
            }
            catch (error) {
                return null;
            }
        };
        this.update = async (userId, data) => {
            try {
                return await databaseService.updateUser(userId, data);
            }
            catch (error) {
                logger.error(`User update error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.delete = async (userId) => {
            try {
                const prisma = databaseService.getPrismaClient();
                return await prisma.user.delete({ where: { userId } });
            }
            catch (error) {
                logger.error(`User delete error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.size = async () => {
            try {
                return await databaseService.getUserCount();
            }
            catch (error) {
                return 0;
            }
        };
        this.addXP = async (userId, xpToAdd, commandName) => {
            try {
                return await databaseService.addUserXP(userId, xpToAdd, commandName);
            }
            catch (error) {
                logger.error(`Add XP error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.getAll = async () => {
            try {
                return await databaseService.getAllUsers();
            }
            catch (error) {
                return [];
            }
        };
    }
}
