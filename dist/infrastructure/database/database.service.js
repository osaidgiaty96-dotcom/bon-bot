import { PrismaClient } from "@prisma/client";
import { cacheService } from "../../core/cache/cache.service.js";
import { logger } from "../../core/logger/logger.service.js";
export const cleanParticipants = (participants) => (Array.isArray(participants) ? participants : []).map((p) => ({
    id: p?.id ?? null,
    admin: p?.admin ?? null,
    lid: p?.lid ?? null,
    phoneNumber: p?.phoneNumber ?? null,
    username: p?.username ?? null,
}));
class DatabaseService {
    constructor() {
        this.CACHE_TTL = {
            USER: 5 * 60 * 1000,
            GROUP: 10 * 60 * 1000,
            SETTINGS: 15 * 60 * 1000,
        };
        this.prisma = new PrismaClient({
            log: ["error"],
        });
        this.initializeConnection();
    }
    static getInstance() {
        if (!DatabaseService.instance) {
            DatabaseService.instance = new DatabaseService();
        }
        return DatabaseService.instance;
    }
    async initializeConnection() {
        try {
            await this.prisma.$connect();
            logger.info("Database connected successfully");
        }
        catch (error) {
            logger.error(`Database connection failed: ${error instanceof Error ? error.message : String(error)}`);
            throw error;
        }
    }
    getPrismaClient() {
        return this.prisma;
    }
    async getUser(userId) {
        const cacheKey = `user:${userId}`;
        const user = await cacheService.getOrSet(cacheKey, () => this.prisma.user.findUnique({ where: { userId } }), this.CACHE_TTL.USER);
        if (user && (!user.level || !user.stats)) {
            return await this.initializeUserLevelAndStats(userId);
        }
        return user;
    }
    async initializeUserLevelAndStats(userId) {
        const cacheKey = `user:${userId}`;
        const user = await this.prisma.user.update({
            where: { userId },
            data: {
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
        });
        cacheService.set(cacheKey, user, this.CACHE_TTL.USER);
        return user;
    }
    async upsertUser(userId, name) {
        const cacheKey = `user:${userId}`;
        const user = await this.prisma.user.upsert({
            where: { userId },
            create: {
                userId,
                name: name || null,
                limit: 30,
                role: "free",
                expired: 0,
                afk: {
                    status: false,
                    reason: null,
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
                name: name || undefined,
            },
        });
        cacheService.set(cacheKey, user, this.CACHE_TTL.USER);
        return user;
    }
    async updateUser(userId, data) {
        const cacheKey = `user:${userId}`;
        const user = await this.prisma.user.upsert({
            where: { userId },
            create: {
                userId,
                name: data.name || null,
                limit: data.limit || 30,
                role: data.role || "free",
                expired: data.expired || 0,
                afk: data.afk || {
                    status: false,
                    reason: null,
                    since: 0,
                },
                level: data.level || {
                    level: 1,
                    xp: 0,
                    totalXp: 0,
                },
                stats: data.stats || {
                    totalCommands: 0,
                    commandsUsed: [],
                    lastCommandTime: 0,
                    joinedAt: Math.floor(Date.now() / 1000),
                },
            },
            update: data,
        });
        cacheService.set(cacheKey, user, this.CACHE_TTL.USER);
        return user;
    }
    async getUserCount() {
        return this.prisma.user.count();
    }
    async addUserXP(userId, xpToAdd, commandName) {
        const cacheKey = `user:${userId}`;
        const user = await this.getUser(userId);
        if (!user) {
            throw new Error("User not found");
        }
        const currentLevel = user.level?.level || 1;
        const currentXp = user.level?.xp || 0;
        const totalXp = user.level?.totalXp || 0;
        const { addXP } = await import("../../utils/leveling.js");
        const result = addXP(currentLevel, currentXp, totalXp, xpToAdd);
        const commandsUsed = user.stats?.commandsUsed || [];
        const commandIndex = commandsUsed.findIndex((c) => c.command === commandName);
        if (commandIndex >= 0) {
            commandsUsed[commandIndex].count++;
        }
        else {
            commandsUsed.push({ command: commandName, count: 1 });
        }
        const updatedUser = await this.prisma.user.update({
            where: { userId },
            data: {
                level: {
                    level: result.newLevel,
                    xp: result.newXp,
                    totalXp: result.newTotalXp,
                },
                stats: {
                    totalCommands: (user.stats?.totalCommands || 0) + 1,
                    commandsUsed,
                    lastCommandTime: Math.floor(Date.now() / 1000),
                    joinedAt: user.stats?.joinedAt || Math.floor(Date.now() / 1000),
                },
            },
        });
        cacheService.delete(cacheKey);
        return {
            user: updatedUser,
            leveledUp: result.leveledUp,
            newLevel: result.leveledUp ? result.newLevel : undefined,
        };
    }
    async getAllUsers() {
        return this.prisma.user.findMany();
    }
    async getGroup(groupId) {
        const cacheKey = `group:${groupId}`;
        return cacheService.getOrSet(cacheKey, () => this.prisma.group.findUnique({ where: { groupId } }), this.CACHE_TTL.GROUP);
    }
    async upsertGroup(groupId, groupData) {
        const cacheKey = `group:${groupId}`;
        const settings = groupData.settings || {};
        settings.antilink = settings.antilink || {};
        const validData = {
            subject: groupData.subject || "",
            subjectOwnerPn: groupData.subjectOwnerPn || null,
            addressingMode: groupData.addressingMode || null,
            size: groupData.size || groupData.participants?.length || 0,
            creation: groupData.creation || 0,
            owner: groupData.owner || null,
            ownerPn: groupData.ownerPn || null,
            owner_country_code: groupData.owner_country_code || null,
            desc: groupData.desc || null,
            descOwner: groupData.descOwner || null,
            descOwnerPn: groupData.descOwnerPn || null,
            descTime: groupData.descTime || null,
            linkedParent: groupData.linkedParent || null,
            joinApprovalMode: groupData.joinApprovalMode || false,
            restrict: groupData.restrict || false,
            announce: groupData.announce || false,
            isCommunity: groupData.isCommunity || false,
            isCommunityAnnounce: groupData.isCommunityAnnounce || false,
            memberAddMode: groupData.memberAddMode ?? true,
            participants: cleanParticipants(groupData.participants),
            ephemeralDuration: groupData.ephemeralDuration || 0,
            settings: {
                notify: settings.notify ?? false,
                welcome: settings.welcome ?? true,
                leave: settings.leave ?? true,
                mute: settings.mute ?? false,
                antilink: {
                    status: settings.antilink.status ?? false,
                    mode: settings.antilink.mode || "kick",
                    list: settings.antilink.list || ["whatsapp"]
                },
                antibot: settings.antibot ?? false,
                banned: settings.banned || []
            }
        };
        const group = await this.prisma.group.upsert({
            where: { groupId },
            create: { groupId, ...validData },
            update: validData,
        });
        cacheService.set(cacheKey, group, this.CACHE_TTL.GROUP);
        return group;
    }
    async updateGroup(groupId, data) {
        const cacheKey = `group:${groupId}`;
        if (data?.groupMetadata) {
            const group = await this.upsertGroup(groupId, data.groupMetadata);
            cacheService.set(cacheKey, group, this.CACHE_TTL.GROUP);
            return group;
        }
        const cleanData = {};
        for (const key in data) {
            if (data[key] !== undefined) {
                cleanData[key] =
                    key === "participants"
                        ? cleanParticipants(data[key])
                        : data[key];
            }
        }
        const group = await this.prisma.group.update({
            where: { groupId },
            data: cleanData,
        });
        cacheService.delete(cacheKey);
        return group;
    }
    async updateGroupSettings(groupId, settings) {
        const cacheKey = `group:${groupId}`;
        const current = await this.prisma.group.findUnique({
            where: { groupId },
            select: { settings: true },
        });
        if (!current)
            throw new Error(`Group ${groupId} not found`);
        const merged = {
            ...current.settings,
            ...settings,
            antilink: {
                ...(current.settings?.antilink || {}),
                ...(settings?.antilink || {}),
            },
        };
        const group = await this.prisma.group.update({
            where: { groupId },
            data: { settings: merged },
        });
        cacheService.delete(cacheKey);
        return group;
    }
    async deleteGroup(groupId) {
        const cacheKey = `group:${groupId}`;
        const result = await this.prisma.group.deleteMany({
            where: { groupId },
        });
        cacheService.delete(cacheKey);
        return result;
    }
    async getGroupCount() {
        return this.prisma.group.count();
    }
    async getAllGroups() {
        return this.prisma.group.findMany();
    }
    async batchUpdateUsers(updates) {
        for (const { userId, data } of updates) {
            const cacheKey = `user:${userId}`;
            cacheService.delete(cacheKey);
            await this.prisma.user.update({ where: { userId }, data });
        }
    }
    async resetUserLimits(limit) {
        await this.prisma.user.updateMany({
            where: {
                userId: {
                    contains: "@s.whatsapp.net",
                },
                role: {
                    in: ["free"],
                },
            },
            data: {
                limit,
            },
        });
        logger.info("User limits reset, clearing user cache");
    }
    async disconnect() {
        await this.prisma.$disconnect();
        logger.info("Database disconnected");
    }
}
export const databaseService = DatabaseService.getInstance();
export const Database = databaseService.getPrismaClient();
