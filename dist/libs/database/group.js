import { Database } from "../index.js";
import { cleanParticipants, databaseService, } from "../../infrastructure/database/database.service.js";
export class Group {
    constructor() {
        this.upsert = (Chisato, groupId) => new Promise(async (resolve, reject) => {
            try {
                const existing = await this.get(groupId);
                if (existing) {
                    resolve(existing);
                    return;
                }
                const groupData = await Chisato.groupMetadata?.(groupId).catch(() => void 0);
                if (!groupData) {
                    resolve(null);
                    return;
                }
                const excludeFields = [
                    "id",
                    "subjectOwner",
                    "subjectTime",
                    "descId",
                    "inviteCode",
                    "author",
                    "settings",
                    "addressingMode",
                    "subjectOwnerPn",
                    "ownerPn",
                    "descOwner",
                    "descOwnerPn",
                    "descTime",
                    "linkedParent",
                    "notify",
                    "owner_country_code",
                ];
                for (const key of Object.keys(groupData)) {
                    if (excludeFields.includes(key)) {
                        delete groupData[key];
                    }
                }
                groupData.ephemeralDuration =
                    groupData.ephemeralDuration || 0;
                groupData.participants = cleanParticipants(groupData.participants);
                const metadata = await Database.group.upsert({
                    where: { groupId },
                    create: {
                        groupId,
                        ...groupData,
                    },
                    update: { groupId, ...groupData },
                });
                Chisato.logger.info(`Added New Group Metadata ${groupId}`);
                resolve(metadata);
            }
            catch (err) {
                reject(err);
            }
        });
        this.get = (groupId) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.group.findUnique({
                    where: { groupId },
                });
                resolve(metadata);
            }
            catch (err) {
                resolve(null);
            }
        });
        this.getAll = () => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.group.findMany();
                resolve(metadata);
            }
            catch (err) {
                reject(err);
            }
        });
        this.getSettings = (groupId) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await Database.group.findUnique({
                    where: { groupId },
                    select: {
                        settings: true,
                    },
                });
                if (!metadata || !metadata.settings) {
                    reject(new Error("Group settings not found"));
                    return;
                }
                resolve(metadata.settings);
            }
            catch (err) {
                reject(err);
            }
        });
        this.update = (groupId, data) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await databaseService.updateGroup(groupId, data);
                resolve(metadata);
            }
            catch (err) {
                reject(err);
            }
        });
        this.updateSettings = (groupId, data) => new Promise(async (resolve, reject) => {
            try {
                const metadata = await databaseService.updateGroupSettings(groupId, data);
                resolve(metadata.settings);
            }
            catch (err) {
                reject(err);
            }
        });
        this.delete = (groupId) => new Promise(async (resolve, reject) => {
            try {
                const result = await Database.group.deleteMany({
                    where: { groupId },
                });
                resolve(result);
            }
            catch (err) {
                reject(err);
            }
        });
        this.size = () => new Promise(async (resolve, reject) => {
            try {
                const group = await Database.group.count();
                resolve(group);
            }
            catch (err) {
                reject(err);
            }
        });
    }
}
