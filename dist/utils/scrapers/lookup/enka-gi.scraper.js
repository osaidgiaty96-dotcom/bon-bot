import axios from "axios";
import { readFileSync, existsSync, writeFileSync, statSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
const ENKA_BASE_URL = "https://enka.network";
const ENKA_STORE_URL = "https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store";
const USER_AGENT = "enka-system";
const REQUEST_TIMEOUT = 10000;
const elementMap = {
    Fire: "Pyro", Ice: "Cryo", Water: "Hydro",
    Wind: "Anemo", Electric: "Electro", Rock: "Geo", Grass: "Dendro",
};
const weaponTypeMap = {
    WEAPON_SWORD_ONE_HAND: "Sword", WEAPON_CLAYMORE: "Claymore",
    WEAPON_POLE: "Polearm", WEAPON_BOW: "Bow", WEAPON_CATALYST: "Catalyst",
};
const STORE_CACHE_TTL = 60 * 60 * 1000;
let charactersCache = null;
let locCache = null;
async function getStoreData(file) {
    const { data } = await axios.get(`${ENKA_STORE_URL}/${file}`, {
        headers: { "User-Agent": USER_AGENT }, timeout: REQUEST_TIMEOUT,
    });
    return data;
}
async function getLocData() {
    if (locCache && Date.now() < locCache.expiresAt)
        return locCache.value;
    const data = await getStoreData("loc.json");
    locCache = { value: data.en, expiresAt: Date.now() + STORE_CACHE_TTL };
    return locCache.value;
}
async function getCharactersData() {
    if (charactersCache && Date.now() < charactersCache.expiresAt)
        return charactersCache.value;
    const data = await getStoreData("characters.json");
    charactersCache = { value: data, expiresAt: Date.now() + STORE_CACHE_TTL };
    return charactersCache.value;
}
let supplementCache = null;
function extractJsObject(str, start) {
    let depth = 0;
    let inString = false;
    let stringChar = "";
    let i = start;
    while (i < str.length) {
        const ch = str[i];
        if (inString) {
            if (ch === "\\") {
                i += 2;
                continue;
            }
            if (ch === stringChar)
                inString = false;
        }
        else {
            if (ch === '"' || ch === "'") {
                inString = true;
                stringChar = ch;
            }
            else if (ch === "{")
                depth++;
            else if (ch === "}") {
                depth--;
                if (depth === 0)
                    return str.slice(start, i + 1);
            }
        }
        i++;
    }
    return null;
}
function normPath(p) {
    if (!p || p === "None")
        return p ?? null;
    return p.replace(/^\/ui\//, "").replace(/\.png$/, "");
}
function parseBundleData(content) {
    const characters = {};
    const weapons = {};
    const charRe = /\b(1000\d{4})\s*:\s*\{/g;
    let m;
    while ((m = charRe.exec(content)) !== null) {
        const avatarId = m[1];
        const objStr = extractJsObject(content, m.index + m[0].length - 1);
        if (!objStr)
            continue;
        const element = (objStr.match(/"?Element"?\s*:\s*"([^"]+)"/) || [])[1] ?? null;
        const sideIcon = (objStr.match(/"?SideIconName"?\s*:\s*"([^"]+)"/) || [])[1] ?? null;
        const quality = (objStr.match(/"?QualityType"?\s*:\s*"([^"]+)"/) || [])[1] ?? null;
        const weaponType = (objStr.match(/"?WeaponType"?\s*:\s*"([^"]+)"/) || [])[1] ?? null;
        const nameHashStr = (objStr.match(/"?NameTextMapHash"?\s*:\s*(\d+)/) || [])[1] ?? null;
        const skillOrderMatch = objStr.match(/"?SkillOrder"?\s*:\s*\[([^\]]*)\]/);
        const skillOrder = skillOrderMatch
            ? skillOrderMatch[1].split(",").map(n => parseInt(n.trim())).filter(n => !isNaN(n))
            : [];
        const skills = {};
        const skillsMatch = objStr.match(/"?Skills"?\s*:\s*(\{[^}]*\})/);
        if (skillsMatch) {
            const kp = /(\d+)\s*:\s*"([^"]+)"/g;
            let km;
            while ((km = kp.exec(skillsMatch[1])) !== null)
                skills[km[1]] = normPath(km[2]) ?? km[2];
        }
        const consts = [];
        const constsMatch = objStr.match(/"?Consts"?\s*:\s*(\[[^\]]*\])/);
        if (constsMatch) {
            const cp = /"([^"]+)"/g;
            let km;
            while ((km = cp.exec(constsMatch[1])) !== null)
                consts.push(normPath(km[1]) ?? km[1]);
        }
        const bareIcon = normPath(sideIcon) ?? "";
        const sideSuffix = bareIcon.replace(/^UI_AvatarIcon_Side_/, "");
        const derivedName = sideSuffix
            ? sideSuffix.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ")
            : null;
        characters[avatarId] = {
            _derivedName: derivedName,
            NameTextMapHash: nameHashStr ? Number(nameHashStr) : null,
            Element: element,
            SideIconName: normPath(sideIcon),
            QualityType: quality,
            WeaponType: weaponType,
            SkillOrder: skillOrder,
            Skills: skills,
            Consts: consts,
        };
    }
    const wRe = /\b(1[0-9]{4})\s*:\s*\{/g;
    while ((m = wRe.exec(content)) !== null) {
        const itemId = m[1];
        const objStr = extractJsObject(content, m.index + m[0].length - 1);
        if (!objStr)
            continue;
        const weaponType = (objStr.match(/"?WeaponType"?\s*:\s*(\d+)/) || [])[1];
        if (!weaponType)
            continue;
        const icon = (objStr.match(/"?Icon"?\s*:\s*"([^"]+)"/) || [])[1] ?? null;
        const awakenIcon = (objStr.match(/"?AwakenIcon"?\s*:\s*"([^"]+)"/) || [])[1] ?? null;
        const nameHashStr = (objStr.match(/"?NameTextMapHash"?\s*:\s*(\d+)/) || [])[1] ?? null;
        const rarity = (objStr.match(/"?Rarity"?\s*:\s*(\d+)/) || [])[1] ?? null;
        weapons[itemId] = {
            Icon: normPath(icon),
            AwakenIcon: normPath(awakenIcon),
            NameTextMapHash: nameHashStr ? Number(nameHashStr) : null,
            RankLevel: rarity ? Number(rarity) : null,
            WeaponType: Number(weaponType),
        };
    }
    const pfps = {};
    const pfpRe = /\b(\d{3,7})\s*:\s*\{\s*IconPath\s*:\s*"([^"]+)"\s*\}/g;
    while ((m = pfpRe.exec(content)) !== null) {
        const id = m[1];
        const bare = (normPath(m[2]) ?? m[2]).replace(/_Circle$/, "");
        if (bare)
            pfps[id] = bare;
    }
    return { characters, weapons, pfps };
}
async function fetchLiveSupplementData() {
    try {
        const homeRes = await axios.get(`${ENKA_BASE_URL}/`, {
            headers: { "User-Agent": USER_AGENT },
            timeout: REQUEST_TIMEOUT,
            responseType: "text",
        });
        const appEntryMatch = homeRes.data.match(/import\("(\.?\/_app\/immutable\/entry\/app\.[^"]+\.js)"\)/);
        if (!appEntryMatch)
            return null;
        const appEntryUrl = `${ENKA_BASE_URL}/${appEntryMatch[1].replace(/^\.?\//, "")}`;
        const appRes = await axios.get(appEntryUrl, {
            headers: { "User-Agent": USER_AGENT },
            timeout: REQUEST_TIMEOUT,
            responseType: "text",
        });
        const chunkMatch = appRes.data.match(/(LodaHoyoView\.svelte_svelte_type_style_lang\.[a-f0-9]+\.js)/);
        if (!chunkMatch)
            return null;
        const bundleUrl = `${ENKA_BASE_URL}/_app/immutable/chunks/${chunkMatch[1]}`;
        const bundleRes = await axios.get(bundleUrl, {
            headers: { "User-Agent": USER_AGENT },
            timeout: 30000,
            responseType: "text",
        });
        return parseBundleData(bundleRes.data);
    }
    catch {
        return null;
    }
}
const SUPPLEMENT_DISK_PATH = resolve(process.cwd(), "temp/gi-store-supplement.json");
function readSupplementFromDisk() {
    if (!existsSync(SUPPLEMENT_DISK_PATH))
        return null;
    try {
        const json = JSON.parse(readFileSync(SUPPLEMENT_DISK_PATH, "utf-8"));
        if (json && !json.pfps)
            json.pfps = {};
        return json;
    }
    catch {
        return null;
    }
}
function writeSupplementToDisk(data) {
    try {
        mkdirSync(dirname(SUPPLEMENT_DISK_PATH), { recursive: true });
        writeFileSync(SUPPLEMENT_DISK_PATH, JSON.stringify({ ...data, _writtenAt: new Date().toISOString() }, null, 2), "utf-8");
    }
    catch { }
}
function diskFileAgeMs() {
    try {
        return Date.now() - statSync(SUPPLEMENT_DISK_PATH).mtimeMs;
    }
    catch {
        return Number.POSITIVE_INFINITY;
    }
}
let inflightRefresh = null;
async function refreshSupplementInBackground() {
    if (inflightRefresh)
        return inflightRefresh;
    inflightRefresh = (async () => {
        try {
            const fresh = await fetchLiveSupplementData();
            if (fresh) {
                if (!fresh.pfps)
                    fresh.pfps = {};
                supplementCache = { value: fresh, expiresAt: Date.now() + STORE_CACHE_TTL };
                writeSupplementToDisk(fresh);
            }
            return fresh;
        }
        finally {
            inflightRefresh = null;
        }
    })();
    return inflightRefresh;
}
async function getSupplementData() {
    if (supplementCache && Date.now() < supplementCache.expiresAt) {
        return supplementCache.value;
    }
    const disk = readSupplementFromDisk();
    if (disk) {
        supplementCache = { value: disk, expiresAt: Date.now() + STORE_CACHE_TTL };
        if (diskFileAgeMs() > STORE_CACHE_TTL) {
            void refreshSupplementInBackground();
        }
        return disk;
    }
    const fresh = await refreshSupplementInBackground();
    if (fresh)
        return fresh;
    return null;
}
export async function warmupGiSupplement() {
    const disk = readSupplementFromDisk();
    if (disk) {
        supplementCache = { value: disk, expiresAt: Date.now() + STORE_CACHE_TTL };
    }
    if (!disk) {
        try {
            await refreshSupplementInBackground();
        }
        catch { }
        return;
    }
    if (diskFileAgeMs() > STORE_CACHE_TTL) {
        void refreshSupplementInBackground();
    }
}
function weaponNameFromIcon(icon) {
    if (!icon)
        return null;
    const bare = icon
        .replace(/UI_EquipIcon_/, "")
        .replace(/_Awaken$/, "");
    const parts = bare.split("_");
    const meaningful = parts.length > 1 ? parts.slice(1) : parts;
    return meaningful.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ") || null;
}
function setNameFromIcon(icon) {
    if (!icon)
        return "Unknown Set";
    const m = icon.match(/UI_RelicIcon_(\d+)_/);
    return m ? `Set ${m[1]}` : "Unknown Set";
}
let pfpsCache = null;
async function getPfpsData() {
    if (pfpsCache && Date.now() < pfpsCache.expiresAt)
        return pfpsCache.value;
    const data = await getStoreData("pfps.json");
    pfpsCache = { value: data, expiresAt: Date.now() + STORE_CACHE_TTL };
    return pfpsCache.value;
}
export async function fetchAllCharacters() {
    const [characters, loc] = await Promise.all([getCharactersData(), getLocData()]);
    const result = [];
    for (const [id, char] of Object.entries(characters)) {
        const name = loc[char.NameTextMapHash];
        if (!name || name === "Traveler")
            continue;
        const rarity = char.QualityType === "QUALITY_ORANGE" || char.QualityType === "QUALITY_ORANGE_SP" ? 5 : 4;
        result.push({
            id,
            name,
            element: elementMap[char.Element] || char.Element || "Unknown",
            weaponType: weaponTypeMap[char.WeaponType] || char.WeaponType || "Unknown",
            rarity,
        });
    }
    const seen = new Set();
    return result.filter(c => { if (seen.has(c.name))
        return false; seen.add(c.name); return true; })
        .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
}
export async function fetchAllWeapons() {
    const { data } = await axios.get("https://genshin.jmp.blue/weapons/all?lang=en", {
        headers: { "User-Agent": USER_AGENT }, timeout: REQUEST_TIMEOUT,
    });
    return data
        .map((w) => ({ id: w.id, name: w.name, type: w.type, rarity: w.rarity }))
        .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
}
const fightProps = {
    "2000": "Max HP",
    "2001": "ATK",
    "2002": "DEF",
    "28": "Elemental Mastery",
    "20": "CRIT Rate",
    "22": "CRIT DMG",
    "23": "Energy Recharge",
    "26": "Healing Bonus",
    "30": "Physical DMG%",
    "40": "Pyro DMG%",
    "41": "Electro DMG%",
    "42": "Hydro DMG%",
    "43": "Dendro DMG%",
    "44": "Anemo DMG%",
    "45": "Geo DMG%",
    "46": "Cryo DMG%",
};
const percentProps = new Set([
    "20", "22", "23", "26", "30",
    "40", "41", "42", "43", "44", "45", "46",
]);
const artifactPropMap = {
    FIGHT_PROP_HP: ["HP", false],
    FIGHT_PROP_ATTACK: ["ATK", false],
    FIGHT_PROP_DEFENSE: ["DEF", false],
    FIGHT_PROP_HP_PERCENT: ["HP%", true],
    FIGHT_PROP_ATTACK_PERCENT: ["ATK%", true],
    FIGHT_PROP_DEFENSE_PERCENT: ["DEF%", true],
    FIGHT_PROP_CRITICAL: ["CRIT Rate", true],
    FIGHT_PROP_CRITICAL_HURT: ["CRIT DMG", true],
    FIGHT_PROP_CHARGE_EFFICIENCY: ["Energy Recharge", true],
    FIGHT_PROP_ELEMENT_MASTERY: ["Elem. Mastery", false],
    FIGHT_PROP_HEAL_ADD: ["Healing Bonus", true],
    FIGHT_PROP_FIRE_ADD_HURT: ["Pyro DMG%", true],
    FIGHT_PROP_WATER_ADD_HURT: ["Hydro DMG%", true],
    FIGHT_PROP_GRASS_ADD_HURT: ["Dendro DMG%", true],
    FIGHT_PROP_ELEC_ADD_HURT: ["Electro DMG%", true],
    FIGHT_PROP_WIND_ADD_HURT: ["Anemo DMG%", true],
    FIGHT_PROP_ROCK_ADD_HURT: ["Geo DMG%", true],
    FIGHT_PROP_ICE_ADD_HURT: ["Cryo DMG%", true],
    FIGHT_PROP_PHYSICAL_ADD_HURT: ["Physical DMG%", true],
    FIGHT_PROP_SHIELD_COST_MINUS_RATIO: ["Shield Str%", true],
};
const artifactSlotMap = {
    EQUIP_BRACER: ["Flower", 0],
    EQUIP_NECKLACE: ["Plume", 1],
    EQUIP_SHOES: ["Sands", 2],
    EQUIP_RING: ["Goblet", 3],
    EQUIP_DRESS: ["Circlet", 4],
};
const genshinElementColors = {
    Pyro: "#ff4d4d", Cryo: "#80dfff", Hydro: "#4d94ff",
    Anemo: "#40ffbf", Electro: "#cc66ff", Geo: "#ffcc00",
    Dendro: "#66cc33",
};
export async function fetchEnkaUser(uid) {
    if (isNaN(Number(uid)))
        throw new Error("UID harus berupa angka.");
    const [apiResult, storeResult, supplementResult] = await Promise.all([
        axios.get(`${ENKA_BASE_URL}/api/uid/${uid}`, {
            headers: { "User-Agent": USER_AGENT },
            timeout: REQUEST_TIMEOUT,
        }).catch((e) => { if (e.response)
            return e.response; throw e; }),
        Promise.all([getCharactersData(), getLocData()]).catch(() => [null, null]),
        getSupplementData().catch(() => null),
    ]);
    const { data, status } = apiResult;
    if (status === 400)
        throw new Error("Format UID tidak valid.");
    if (status === 404)
        throw new Error("Player tidak ditemukan.");
    if (status === 424)
        throw new Error("Enka.Network sedang maintenance.");
    if (status === 429)
        throw new Error("Rate limit tercapai. Coba lagi nanti.");
    if (status !== 200)
        throw new Error(`Request gagal: ${status}`);
    const [charStore, loc] = storeResult;
    const supplement = supplementResult;
    const info = data.playerInfo || {};
    const characters = (data.avatarInfoList || []).map((avatar) => {
        const propMap = avatar.propMap || {};
        const equipList = avatar.equipList || [];
        const fpm = avatar.fightPropMap || {};
        const charId = String(avatar.avatarId);
        const skillDepotId = String(avatar.skillDepotId ?? "");
        const storeChar = charStore?.[charId] ??
            (skillDepotId ? charStore?.[`${charId}-${skillDepotId}`] : undefined) ??
            charStore?.[charId.split("-")[0]] ??
            supplement?.characters?.[charId];
        const nameHash = storeChar?.NameTextMapHash ? String(storeChar.NameTextMapHash) : null;
        const charName = (loc && nameHash ? (loc[nameHash] || null) : null) ?? storeChar?._derivedName ?? null;
        const element = elementMap[storeChar?.Element ?? ""] || storeChar?.Element || "Unknown";
        const elementColor = genshinElementColors[element] ?? "#888888";
        const weaponType = weaponTypeMap[storeChar?.WeaponType ?? ""] || storeChar?.WeaponType || "Unknown";
        const rarity = storeChar?.QualityType?.includes("ORANGE") ? 5 : 4;
        const sideIcon = storeChar?.SideIconName ?? "";
        const iconSuffix = sideIcon.replace("UI_AvatarIcon_Side_", "");
        const portrait = iconSuffix ? `UI_Gacha_AvatarImg_${iconSuffix}` : null;
        const level = propMap["4001"]?.val ? Number(propMap["4001"].val) : 0;
        const ascension = propMap["1002"]?.val ? Number(propMap["1002"].val) : 0;
        const maxLevel = [20, 40, 50, 60, 70, 80, 90][ascension] ?? 90;
        const weaponEquip = equipList.find((e) => e.weapon);
        const wFlat = weaponEquip?.flat ?? {};
        const weaponNameFromLoc = loc && wFlat.nameTextMapHash ? (loc[String(wFlat.nameTextMapHash)] || null) : null;
        const weaponName = weaponNameFromLoc ?? weaponNameFromIcon(wFlat.icon);
        const stats = [];
        for (const [id, name] of Object.entries(fightProps)) {
            const val = fpm[id];
            if (val && val > 0) {
                stats.push({
                    name,
                    value: percentProps.has(id) ? `${(val * 100).toFixed(1)}%` : Math.round(val).toLocaleString(),
                });
            }
        }
        const artifacts = [];
        for (const equip of equipList) {
            if (!equip.reliquary)
                continue;
            const flat = equip.flat ?? {};
            const slotInfo = artifactSlotMap[flat.equipType];
            if (!slotInfo)
                continue;
            const setName = (loc && flat.setNameTextMapHash
                ? loc[String(flat.setNameTextMapHash)] || null
                : null) ?? setNameFromIcon(flat.icon);
            const mainId = flat.reliquaryMainstat?.mainPropId ?? "";
            const mainPropInfo = artifactPropMap[mainId];
            const mainVal = flat.reliquaryMainstat?.statValue ?? 0;
            const mainStat = {
                name: mainPropInfo?.[0] ?? mainId ?? "Unknown",
                value: mainPropInfo?.[1]
                    ? `${mainVal.toFixed(1)}%`
                    : Math.round(mainVal).toLocaleString(),
            };
            const subStats = (flat.reliquarySubstats ?? []).map((sub) => {
                const info = artifactPropMap[sub.appendPropId];
                const val = sub.statValue ?? 0;
                return {
                    name: info?.[0] ?? sub.appendPropId ?? "Unknown",
                    value: info?.[1]
                        ? `${val.toFixed(1)}%`
                        : Math.round(val).toLocaleString(),
                };
            });
            artifacts.push({
                slot: slotInfo[0],
                setName,
                rarity: flat.rankLevel ?? 5,
                level: (equip.reliquary?.level ?? 1) - 1,
                icon: flat.icon ?? null,
                mainStat,
                subStats,
            });
        }
        artifacts.sort((a, b) => {
            const order = ["Flower", "Plume", "Sands", "Goblet", "Circlet"];
            return order.indexOf(a.slot) - order.indexOf(b.slot);
        });
        const skillLevelMap = avatar.skillLevelMap ?? {};
        const skillOrder = storeChar?.SkillOrder ?? [];
        const skillIcons = storeChar?.Skills ?? {};
        const sortedIds = skillOrder.length >= 3
            ? skillOrder.slice(0, 3)
            : Object.keys(skillLevelMap).map(Number).sort((a, b) => a - b).slice(0, 3);
        const skillLabels = ["Normal", "Skill", "Burst"];
        const skills = sortedIds.map((id, i) => ({
            name: skillLabels[i] ?? `Skill ${i + 1}`,
            level: skillLevelMap[String(id)] ?? 1,
            icon: skillIcons[String(id)] ?? null,
        }));
        return {
            name: charName,
            element,
            elementColor,
            weaponType,
            rarity,
            portrait,
            level,
            maxLevel,
            constellation: (avatar.talentIdList ?? []).length,
            constellationIcons: (storeChar?.Consts ?? []).map((c) => `${ENKA_BASE_URL}/ui/${c}.png`),
            friendship: avatar.fetterInfo?.expLevel ?? 0,
            weapon: weaponEquip ? {
                name: weaponName,
                level: weaponEquip.weapon?.level ?? 0,
                refinement: weaponEquip.weapon?.affixMap
                    ? Object.values(weaponEquip.weapon.affixMap)[0] + 1
                    : 1,
                stars: wFlat.rankLevel ?? 0,
                icon: wFlat.icon ?? null,
            } : null,
            stats,
            artifacts,
            skills,
        };
    });
    const pfpId = data.playerInfo?.profilePicture?.id;
    let profileIcon = null;
    if (pfpId) {
        try {
            const pfps = await getPfpsData();
            const pfp = pfps[String(pfpId)];
            if (pfp?.iconPath) {
                const iconName = pfp.iconPath.includes("_7")
                    ? pfp.iconPath
                    : pfp.iconPath.replace("_Circle", "");
                profileIcon = `${ENKA_BASE_URL}/ui/${iconName}.png`;
            }
        }
        catch { }
        if (!profileIcon) {
            try {
                const sup = await getSupplementData();
                const supIcon = sup?.pfps?.[String(pfpId)];
                if (supIcon) {
                    profileIcon = `${ENKA_BASE_URL}/ui/${supIcon}.png`;
                }
            }
            catch { }
        }
    }
    if (!profileIcon) {
        const showList = info.showAvatarInfoList ?? [];
        const firstAvatar = showList[0]?.avatarId ?? (data.avatarInfoList?.[0]?.avatarId);
        if (firstAvatar && charStore) {
            const c = charStore[String(firstAvatar)];
            if (c?.SideIconName) {
                const parts = c.SideIconName.split("_");
                profileIcon = `${ENKA_BASE_URL}/ui/UI_AvatarIcon_${parts[parts.length - 1]}.png`;
            }
        }
    }
    return {
        uid: Number(uid),
        nickname: info.nickname || "Unknown",
        signature: info.signature || null,
        level: info.level || 0,
        worldLevel: info.worldLevel || 0,
        achievements: info.finishAchievementNum || 0,
        spiralAbyss: info.towerFloorIndex
            ? { floor: info.towerFloorIndex, chamber: info.towerLevelIndex }
            : null,
        profileIcon,
        characters,
        url: `${ENKA_BASE_URL}/u/${uid}/`,
    };
}
