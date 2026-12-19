import { databaseService } from "../../infrastructure/database/database.service.js";
import { logger } from "../../core/logger/logger.service.js";
export class Group {
    constructor() {
        this.upsert = async (Chisato, groupId) => {
            try {
                const existing = await databaseService.getGroup(groupId);
                if (existing)
                    return existing;
                if (!Chisato.groupMetadata)
                    return null;
                const groupData = await Chisato.groupMetadata(groupId).catch(() => null);
                if (!groupData)
                    return null;
                const group = await databaseService.upsertGroup(groupId, groupData);
                logger.info(`Added new group: ${groupId}`);
                return group;
            }
            catch (error) {
                logger.error(`Group upsert error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.get = async (groupId) => {
            try {
                return await databaseService.getGroup(groupId);
            }
            catch (error) {
                return null;
            }
        };
        this.getAll = async () => {
            try {
                return await databaseService.getAllGroups();
            }
            catch (error) {
                return [];
            }
        };
        this.getSettings = async (groupId) => {
            try {
                const group = await databaseService.getGroup(groupId);
                return group?.settings || null;
            }
            catch (error) {
                return null;
            }
        };
        this.update = async (groupId, data) => {
            try {
                return await databaseService.updateGroup(groupId, data);
            }
            catch (error) {
                logger.error(`Group update error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.updateSettings = async (groupId, data) => {
            try {
                const group = await databaseService.updateGroupSettings(groupId, data);
                return group?.settings || null;
            }
            catch (error) {
                logger.error(`Group settings update error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.delete = async (groupId) => {
            try {
                return await databaseService.deleteGroup(groupId);
            }
            catch (error) {
                logger.error(`Group delete error: ${error instanceof Error ? error.message : String(error)}`);
                throw error;
            }
        };
        this.size = async () => {
            try {
                return await databaseService.getGroupCount();
            }
            catch (error) {
                return 0;
            }
        };
    }
}
