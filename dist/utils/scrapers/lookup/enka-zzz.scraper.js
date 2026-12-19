import axios from "axios";
const ENKA_BASE = "https://enka.network";
const STORE_BASE = "https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/zzz";
const UA = "ChisatoBOT/1.0";
const TIMEOUT = 15000;
const CACHE_TTL = 60 * 60 * 1000;
let avatarsCache = null;
let weaponsCache = null;
let equipmentCache = null;
let pfpsCache = null;
async function getAvatars() {
    if (avatarsCache && Date.now() < avatarsCache.expiresAt)
        return avatarsCache.value;
    const { data } = await axios.get(`${STORE_BASE}/avatars.json`, { headers: { "User-Agent": UA }, timeout: TIMEOUT });
    avatarsCache = { value: data, expiresAt: Date.now() + CACHE_TTL };
    return data;
}
async function getWeapons() {
    if (weaponsCache && Date.now() < weaponsCache.expiresAt)
        return weaponsCache.value;
    const { data } = await axios.get(`${STORE_BASE}/weapons.json`, { headers: { "User-Agent": UA }, timeout: TIMEOUT });
    weaponsCache = { value: data, expiresAt: Date.now() + CACHE_TTL };
    return data;
}
async function getEquipment() {
    if (equipmentCache && Date.now() < equipmentCache.expiresAt)
        return equipmentCache.value;
    try {
        const { data } = await axios.get(`${STORE_BASE}/equipment.json`, { headers: { "User-Agent": UA }, timeout: TIMEOUT });
        equipmentCache = { value: data, expiresAt: Date.now() + CACHE_TTL };
        return data;
    }
    catch {
        return {};
    }
}
const ZZZ_PROP_MAP = {
    11101: ["HP", false], 11102: ["HP%", true], 11103: ["HP", false],
    11104: ["HP%", true], 11105: ["HP", false],
    12101: ["ATK", false], 12102: ["ATK%", true], 12103: ["ATK", false],
    13101: ["DEF", false], 13102: ["DEF%", true], 13103: ["DEF", false],
    20101: ["CRIT Rate", true], 20103: ["CRIT Rate", true],
    21101: ["CRIT DMG", true], 21103: ["CRIT DMG", true],
    12201: ["Impact", false], 12202: ["Impact%", true], 12203: ["Impact", false],
    23101: ["PEN Ratio", true], 23103: ["PEN Ratio", true],
    23201: ["PEN", false], 23203: ["PEN", false],
    30501: ["Energy Regen", false], 30502: ["Energy Regen%", true], 30503: ["Energy Regen", false],
    31201: ["Anomaly Mastery", false], 31203: ["Anomaly Mastery", false],
    31401: ["Anomaly Prof.", false], 31402: ["Anomaly Prof.%", true], 31403: ["Anomaly Prof.", false],
    31501: ["Physical DMG%", true], 31503: ["Physical DMG%", true],
    31601: ["Fire DMG%", true], 31603: ["Fire DMG%", true],
    31701: ["Ice DMG%", true], 31703: ["Ice DMG%", true],
    31801: ["Electric DMG%", true], 31803: ["Electric DMG%", true],
    31901: ["Ether DMG%", true], 31903: ["Ether DMG%", true],
    32001: ["RP Regen", false],
};
function formatZZZProp(propId, rawValue) {
    const info = ZZZ_PROP_MAP[propId];
    const name = info ? info[0] : `Prop #${propId}`;
    const isPercent = info ? info[1] : false;
    const value = isPercent
        ? `${(rawValue / 100).toFixed(1)}%`
        : Math.round(rawValue).toLocaleString();
    return { name, value };
}
function extractAgentName(charData, id) {
    if (!charData)
        return `ID:${id}`;
    const raw = charData.Name ?? charData.Code ?? String(id);
    const parts = raw.split("_");
    return parts[parts.length - 1] || raw;
}
async function getZZZPfps() {
    if (pfpsCache && Date.now() < pfpsCache.expiresAt)
        return pfpsCache.value;
    const { data } = await axios.get(`${STORE_BASE}/pfps.json`, { headers: { "User-Agent": UA }, timeout: TIMEOUT });
    pfpsCache = { value: data, expiresAt: Date.now() + CACHE_TTL };
    return data;
}
export async function fetchZZZUser(uid) {
    if (isNaN(Number(uid)))
        throw new Error("UID harus berupa angka.");
    const [apiResult, storeData] = await Promise.all([
        axios.get(`${ENKA_BASE}/api/zzz/uid/${uid}`, {
            headers: { "User-Agent": UA }, timeout: TIMEOUT,
        }).catch((e) => e.response ? e.response : (() => { throw e; })()),
        Promise.all([getAvatars(), getWeapons(), getEquipment()]).catch(() => [null, null, null]),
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
    const [avatars, weapons, equipment] = storeData;
    const profile = data.PlayerInfo?.SocialDetail?.ProfileDetail ?? {};
    const showcase = data.PlayerInfo?.ShowcaseDetail?.AvatarList ?? [];
    const agents = showcase.map((a) => {
        const charData = avatars ? (avatars[String(a.Id)] ?? null) : null;
        const name = extractAgentName(charData, a.Id);
        const portrait = charData?.Image ? `${ENKA_BASE}${charData.Image}` : null;
        let weapon = null;
        if (a.Weapon) {
            const wepData = weapons ? (weapons[String(a.Weapon.Id)] ?? null) : null;
            const wepName = wepData?.ItemName && !wepData.ItemName.startsWith("Item_")
                ? wepData.ItemName
                : `W-Engine #${a.Weapon.Id}`;
            weapon = {
                id: a.Weapon.Id,
                name: wepName,
                level: a.Weapon.Level ?? 0,
                stars: (wepData?.Rarity ?? 2) + 1,
                refine: a.Weapon.UpgradeLevel ?? 1,
            };
        }
        const stats = [];
        if (charData?.BaseProps) {
            for (const [propId, val] of Object.entries(charData.BaseProps)) {
                if (Number(val) > 0)
                    stats.push(formatZZZProp(Number(propId), Number(val)));
            }
        }
        const discs = [];
        for (const entry of (a.EquippedList ?? [])) {
            const slot = entry.Slot ?? 0;
            const eq = entry.Equipment;
            if (!eq)
                continue;
            const itemId = eq.Id ?? 0;
            const level = eq.Level ?? 0;
            const eqItem = equipment?.Items?.[String(itemId)];
            const suitId = eqItem?.SuitId;
            const suitData = suitId ? equipment?.Suits?.[String(suitId)] : null;
            let setName = `Set ${String(itemId).slice(0, 3)}`;
            if (suitData?.Icon) {
                const match = suitData.Icon.match(/Suit(.+)\.png$/);
                if (match)
                    setName = match[1].replace(/([A-Z])/g, " $1").trim();
            }
            const rarity = (eqItem?.Rarity ?? 3) + 1;
            const mainRaw = (eq.MainPropertyList ?? [])[0];
            const mainStat = mainRaw
                ? formatZZZProp(mainRaw.PropertyId ?? 0, mainRaw.PropertyValue ?? 0)
                : { name: "Unknown", value: "—" };
            const subStats = (eq.RandomPropertyList ?? []).map((p) => formatZZZProp(p.PropertyId ?? 0, p.PropertyValue ?? 0));
            if (slot >= 1 && slot <= 6) {
                discs.push({ slot, setName, rarity, level, mainStat, subStats });
            }
        }
        discs.sort((a, b) => a.slot - b.slot);
        const skillMap = { 0: 0, 1: 1, 2: 2, 6: 3, 3: 4 };
        const skillLevels = [1, 1, 1, 1, 1];
        for (const sk of (a.SkillLevelList ?? [])) {
            const idx = sk.Index ?? -1;
            const slot = skillMap[idx];
            if (slot !== undefined)
                skillLevels[slot] = sk.Level ?? 1;
        }
        return {
            id: a.Id,
            name,
            level: a.Level ?? 0,
            promotion: a.PromotionLevel ?? 0,
            mindscape: a.TalentLevel ?? 0,
            coreSkill: a.CoreSkillEnhancement ?? 0,
            rarity: charData?.Rarity != null ? charData.Rarity + 1 : 4,
            element: charData?.ElementTypes ?? [],
            specialty: charData?.ProfessionType ?? "Unknown",
            portrait,
            weapon,
            stats,
            discs,
            skillLevels,
        };
    });
    const profileId = profile.ProfileId;
    let profileIcon = null;
    if (profileId) {
        try {
            const pfps = await getZZZPfps();
            const pfp = pfps[String(profileId)];
            if (pfp?.Icon)
                profileIcon = `https://enka.network${pfp.Icon}`;
        }
        catch { }
    }
    return {
        uid: Number(uid),
        nickname: profile.Nickname || "Unknown",
        description: data.PlayerInfo?.SocialDetail?.Desc ?? null,
        level: profile.Level ?? 0,
        profileIcon,
        agents,
        url: `${ENKA_BASE}/zzz/${uid}/`,
    };
}
export async function fetchAllZZZAgents() {
    const avatars = await getAvatars();
    const result = [];
    for (const [id, char] of Object.entries(avatars)) {
        const name = extractAgentName(char, Number(id));
        result.push({
            id, name,
            element: char.ElementTypes ?? [],
            specialty: char.ProfessionType ?? "Unknown",
            rarity: (char.Rarity ?? 3) + 1,
        });
    }
    return result.sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
}
export async function fetchAllZZZWeapons() {
    const weapons = await getWeapons();
    const result = [];
    for (const [id, wep] of Object.entries(weapons)) {
        const raw = wep.ItemName ?? "";
        const name = raw.startsWith("Item_") ? `W-Engine #${id}` : raw;
        result.push({
            id, name,
            specialty: wep.ProfessionType ?? "Unknown",
            rarity: (wep.Rarity ?? 2) + 1,
        });
    }
    return result.sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
}
