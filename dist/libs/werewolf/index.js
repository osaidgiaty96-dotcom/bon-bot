import fs from "fs";
import path from "path";
export const ROLE_INFO = {
    villager: {
        team: "village",
        emoji: "👨‍🌾",
        title: "Warga",
        desc: "Warga biasa. Gunakan logika dan diskusi untuk menemukan serigala!",
    },
    werewolf: {
        team: "werewolf",
        emoji: "🐺",
        title: "Serigala",
        desc: "Bunuh satu warga setiap malam. Kalahkan tim desa!",
    },
    alpha_werewolf: {
        team: "werewolf",
        emoji: "🐺",
        title: "Alpha Serigala",
        desc: "Imun dari penglihatan Peramal! Bunuh bersama serigala lain setiap malam.",
    },
    seer: {
        team: "village",
        emoji: "🔮",
        title: "Peramal",
        desc: "Setiap malam kamu bisa mengecek apakah seseorang Serigala atau bukan.",
    },
    doctor: {
        team: "village",
        emoji: "🩺",
        title: "Dokter",
        desc: "Setiap malam kamu bisa menyelamatkan satu orang dari serangan malam. Tidak bisa menyelamatkan orang yang sama 2 malam berturut-turut.",
    },
    bodyguard: {
        team: "village",
        emoji: "🛡️",
        title: "Pengawal",
        desc: "Sekali per game, kamu bisa melindungi pemain lain. Jika mereka diserang, kamu yang mati.",
    },
    witch: {
        team: "village",
        emoji: "🧪",
        title: "Penyihir",
        desc: "Kamu punya 1 ramuan penyembuh dan 1 ramuan racun. Gunakan bijak!",
    },
    hunter: {
        team: "village",
        emoji: "🏹",
        title: "Pemburu",
        desc: "Jika kamu mati kapanpun, kamu bisa menembak 1 pemain sebelum pergi.",
    },
    mayor: {
        team: "village",
        emoji: "🎖️",
        title: "Walikota",
        desc: "Suaramu bernilai 2 saat voting siang!",
    },
    minion: {
        team: "werewolf",
        emoji: "😈",
        title: "Antek",
        desc: "Kamu tahu siapa serigalanya! Bantu mereka menang. Desa menang jika semua serigala mati, termasuk kamu.",
    },
    cursed: {
        team: "village",
        emoji: "💀",
        title: "Terkutuk",
        desc: "Jika diserang serigala, kamu berubah jadi serigala alih-alih mati!",
    },
    kid: {
        team: "village",
        emoji: "👶",
        title: "Anak Kecil",
        desc: "Jika kamu divoting keluar oleh desa, desa langsung KALAH!",
    },
};
const ROLE_IMAGE = {
    villager: "villager.png",
    werewolf: "werewolf.png",
    alpha_werewolf: "alpha_werewolf.png",
    seer: "seer.png",
    doctor: "doctor.png",
    bodyguard: "bodyguard.png",
    witch: "witch.png",
    hunter: "hunter.png",
    mayor: "mayor.png",
    minion: "minion.png",
    cursed: "cursed.png",
    kid: "kid.png",
};
function buildRolePool(count) {
    const presets = [
        ["werewolf", "seer", "villager", "villager"],
        ["werewolf", "seer", "doctor", "villager", "villager"],
        ["werewolf", "werewolf", "seer", "doctor", "villager", "villager"],
        ["werewolf", "werewolf", "seer", "doctor", "witch", "villager", "villager"],
        ["werewolf", "werewolf", "seer", "doctor", "witch", "hunter", "villager", "villager"],
        ["werewolf", "werewolf", "alpha_werewolf", "seer", "doctor", "witch", "hunter", "villager", "villager"],
        ["werewolf", "werewolf", "alpha_werewolf", "seer", "doctor", "witch", "hunter", "bodyguard", "minion", "villager"],
        ["werewolf", "werewolf", "alpha_werewolf", "seer", "doctor", "witch", "hunter", "bodyguard", "minion", "cursed", "villager"],
        ["werewolf", "werewolf", "alpha_werewolf", "seer", "doctor", "witch", "hunter", "bodyguard", "minion", "cursed", "mayor", "villager"],
    ];
    if (count >= 4 && count <= 12) {
        return [...presets[count - 4]];
    }
    const pool = [...presets[8]];
    for (let i = 12; i < count; i++) {
        pool.push(i % 4 === 0 ? "werewolf" : "villager");
    }
    return pool;
}
const games = new Map();
const playerGameIndex = new Map();
export function createNightState() {
    return {
        werewolfVotes: new Map(),
        seerDone: false,
        witchHeal: false,
        submitted: new Set(),
    };
}
export function getGame(groupId) {
    return games.get(groupId);
}
export function getGameByPlayer(playerJid) {
    const gid = playerGameIndex.get(playerJid);
    return gid ? games.get(gid) : undefined;
}
export function hasActiveGame(groupId) {
    return games.has(groupId);
}
export function isInAnyGame(playerJid) {
    return playerGameIndex.has(playerJid);
}
export function resolveGame(from, sender) {
    if (from.endsWith("@g.us"))
        return getGame(from);
    return getGameByPlayer(sender);
}
export function setLangVote(game, playerJid, lang) {
    game.langVotes.set(playerJid, lang);
}
export function resolveLang(game) {
    const en = [...game.langVotes.values()].filter((v) => v === "en").length;
    const id = [...game.langVotes.values()].filter((v) => v === "id").length;
    return en > id ? "en" : "id";
}
export function alivePlayers(game) {
    return [...game.players.values()].filter((p) => p.isAlive);
}
export function aliveWolves(game) {
    return alivePlayers(game).filter((p) => p.role === "werewolf" || p.role === "alpha_werewolf");
}
export function checkWinCondition(game) {
    const wolves = aliveWolves(game);
    const village = alivePlayers(game).filter((p) => ROLE_INFO[p.role].team === "village");
    if (wolves.length === 0)
        return "village";
    if (wolves.length >= village.length)
        return "werewolf";
    return null;
}
export function getRoleImageBuffer(role) {
    try {
        return fs.readFileSync(path.join(process.cwd(), "media", "werewolf_player", ROLE_IMAGE[role]));
    }
    catch {
        return null;
    }
}
export function resolveTarget(game, arg, mentions) {
    if (mentions.length > 0) {
        const p = game.players.get(mentions[0]);
        return p?.isAlive ? p : null;
    }
    const raw = (arg ?? "").trim();
    if (!raw)
        return null;
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 7) {
        const phoneJid = `${digits}@s.whatsapp.net`;
        const direct = game.players.get(phoneJid);
        if (direct?.isAlive)
            return direct;
        for (const player of game.players.values()) {
            if (player.isAlive && player.jid.split("@")[0] === digits) {
                return player;
            }
        }
        return null;
    }
    const num = parseInt(raw, 10);
    if (!isNaN(num) && num > 0) {
        const alive = alivePlayers(game);
        return alive[num - 1] ?? null;
    }
    return null;
}
export function createGame(groupId, hostId, hostName) {
    if (games.has(groupId))
        return false;
    const game = {
        groupId,
        hostId,
        players: new Map(),
        phase: "lobby",
        round: 0,
        night: createNightState(),
        dayVotes: new Map(),
        lang: "id",
        langVotes: new Map(),
    };
    game.players.set(hostId, makePlayer(hostId, hostName));
    playerGameIndex.set(hostId, groupId);
    games.set(groupId, game);
    return true;
}
function makePlayer(jid, name) {
    return {
        jid,
        name,
        role: "villager",
        isAlive: true,
        hasUsedShield: false,
        witchHealUsed: false,
        witchPoisonUsed: false,
    };
}
export function joinGame(groupId, playerJid, playerName) {
    const game = games.get(groupId);
    if (!game)
        return "no_game";
    if (game.phase !== "lobby")
        return "game_started";
    if (game.players.has(playerJid))
        return "already_joined";
    if (playerGameIndex.has(playerJid))
        return "in_other_game";
    game.players.set(playerJid, makePlayer(playerJid, playerName));
    playerGameIndex.set(playerJid, groupId);
    return "ok";
}
export function leaveGame(groupId, playerJid) {
    const game = games.get(groupId);
    if (!game)
        return "no_game";
    if (game.phase !== "lobby")
        return "game_started";
    if (!game.players.has(playerJid))
        return "not_in_game";
    game.players.delete(playerJid);
    playerGameIndex.delete(playerJid);
    return "ok";
}
export function assignRoles(game) {
    const pool = buildRolePool(game.players.size);
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let idx = 0;
    for (const player of game.players.values()) {
        player.role = pool[idx++];
    }
}
export function submitWolfKill(game, wolfJid, targetJid) {
    game.night.werewolfVotes.set(wolfJid, targetJid);
    const wolves = aliveWolves(game);
    const votes = [...game.night.werewolfVotes.values()];
    if (wolves.length === 1 || game.night.werewolfVotes.size >= wolves.length) {
        const tally = new Map();
        for (const v of votes)
            tally.set(v, (tally.get(v) ?? 0) + 1);
        let best = "", bestCount = 0;
        for (const [jid, c] of tally) {
            if (c > bestCount) {
                best = jid;
                bestCount = c;
            }
        }
        game.night.resolvedKill = best;
        return best;
    }
    return undefined;
}
export function resolveNight(game) {
    const night = game.night;
    const killTarget = night.resolvedKill;
    let killed = null;
    let killedBy = null;
    let protected_ = false;
    if (killTarget) {
        const target = game.players.get(killTarget);
        if (target?.isAlive) {
            const isSaved = night.doctorTarget === killTarget ||
                (night.witchHeal && night.bodyguardTarget !== killTarget);
            const bgProtects = night.bodyguardTarget === killTarget;
            if (isSaved && !bgProtects) {
                protected_ = true;
            }
            else if (bgProtects) {
                const bg = [...game.players.values()].find((p) => p.role === "bodyguard" && p.isAlive && !p.hasUsedShield);
                if (bg) {
                    bg.hasUsedShield = true;
                    bg.isAlive = false;
                    killed = bg;
                    killedBy = "bodyguard_trade";
                }
                else {
                    if (target.role === "cursed") {
                        target.role = "werewolf";
                    }
                    else {
                        target.isAlive = false;
                        killed = target;
                        killedBy = "wolves";
                    }
                }
            }
            else {
                if (target.role === "cursed") {
                    target.role = "werewolf";
                }
                else {
                    target.isAlive = false;
                    killed = target;
                    killedBy = "wolves";
                }
            }
        }
    }
    if (night.witchPoison) {
        const pt = game.players.get(night.witchPoison);
        if (pt?.isAlive) {
            pt.isAlive = false;
            if (!killed) {
                killed = pt;
                killedBy = "witch";
            }
        }
    }
    if (night.doctorTarget)
        game.lastDoctorSave = night.doctorTarget;
    else if (!night.witchHeal)
        game.lastDoctorSave = undefined;
    game.night = createNightState();
    game.round++;
    return { killed, killedBy, protected: protected_ };
}
export function submitVote(game, voterJid, targetJid) {
    game.dayVotes.set(voterJid, targetJid);
}
export function tallyVotes(game) {
    const tally = new Map();
    for (const [voter, target] of game.dayVotes) {
        const p = game.players.get(voter);
        const weight = p?.role === "mayor" ? 2 : 1;
        tally.set(target, (tally.get(target) ?? 0) + weight);
    }
    return tally;
}
export function resolveVote(game) {
    const tally = tallyVotes(game);
    if (tally.size === 0)
        return null;
    let maxVotes = 0;
    let leaders = [];
    for (const [jid, votes] of tally) {
        if (votes > maxVotes) {
            maxVotes = votes;
            leaders = [jid];
        }
        else if (votes === maxVotes) {
            leaders.push(jid);
        }
    }
    const winnerId = leaders[Math.floor(Math.random() * leaders.length)];
    const eliminated = game.players.get(winnerId) ?? null;
    if (eliminated)
        eliminated.isAlive = false;
    game.dayVotes.clear();
    return eliminated;
}
export function endGame(groupId) {
    const game = games.get(groupId);
    if (!game)
        return;
    if (game.timer)
        clearTimeout(game.timer);
    if (game.voteTimer)
        clearTimeout(game.voteTimer);
    for (const jid of game.players.keys()) {
        playerGameIndex.delete(jid);
    }
    games.delete(groupId);
}
