export function getXPForLevel(level) {
    return Math.floor(100 * Math.pow(level, 2) + 50 * level);
}
export function getLevelFromXP(totalXp) {
    let level = 1;
    let xpNeeded = getXPForLevel(level);
    while (totalXp >= xpNeeded) {
        totalXp -= xpNeeded;
        level++;
        xpNeeded = getXPForLevel(level);
    }
    return level;
}
export function getCurrentLevelXP(totalXp) {
    let level = 1;
    let xpNeeded = getXPForLevel(level);
    while (totalXp >= xpNeeded) {
        totalXp -= xpNeeded;
        level++;
        xpNeeded = getXPForLevel(level);
    }
    return totalXp;
}
export function addXP(currentLevel, currentXp, totalXp, xpToAdd) {
    const newTotalXp = totalXp + xpToAdd;
    let newXp = currentXp + xpToAdd;
    let newLevel = currentLevel;
    let leveledUp = false;
    let levelsGained = 0;
    while (newXp >= getXPForLevel(newLevel)) {
        newXp -= getXPForLevel(newLevel);
        newLevel++;
        leveledUp = true;
        levelsGained++;
    }
    return {
        newLevel,
        newXp,
        newTotalXp,
        leveledUp,
        levelsGained
    };
}
export function getRankInfo(level) {
    if (level >= 100) {
        return { rank: "Legendary", emoji: "👑", color: "#FFD700" };
    }
    else if (level >= 80) {
        return { rank: "Mythical", emoji: "🔮", color: "#9B59B6" };
    }
    else if (level >= 60) {
        return { rank: "Master", emoji: "⭐", color: "#E74C3C" };
    }
    else if (level >= 40) {
        return { rank: "Expert", emoji: "💎", color: "#3498DB" };
    }
    else if (level >= 25) {
        return { rank: "Advanced", emoji: "🎖️", color: "#1ABC9C" };
    }
    else if (level >= 15) {
        return { rank: "Intermediate", emoji: "🥉", color: "#95A5A6" };
    }
    else if (level >= 5) {
        return { rank: "Novice", emoji: "🎯", color: "#2ECC71" };
    }
    else {
        return { rank: "Beginner", emoji: "🌱", color: "#BDC3C7" };
    }
}
export function getLevelInfo(level, xp, totalXp) {
    const xpNeeded = getXPForLevel(level);
    const xpToNextLevel = xpNeeded - xp;
    const { rank, emoji } = getRankInfo(level);
    return {
        level,
        xp,
        totalXp,
        xpNeeded,
        xpToNextLevel,
        rank,
        rankEmoji: emoji
    };
}
export function calculateXPReward(commandCategory, isPremium = false) {
    let baseXP = 10;
    const categoryMultipliers = {
        "owner": 5,
        "premium": 3,
        "downloader": 2,
        "converter": 2,
        "search": 1.5,
        "anime": 1.5,
        "group": 1.3,
        "general": 1,
        "misc": 0.8
    };
    const multiplier = categoryMultipliers[commandCategory.toLowerCase()] || 1;
    baseXP *= multiplier;
    if (isPremium) {
        baseXP *= 1.5;
    }
    const randomBonus = Math.floor(Math.random() * 0.2 * baseXP);
    return Math.floor(baseXP + randomBonus);
}
export function formatLevelDisplay(levelInfo) {
    const progress = (levelInfo.xp / levelInfo.xpNeeded) * 100;
    const progressBar = generateProgressBar(progress, 10);
    return `${levelInfo.rankEmoji} **${levelInfo.rank}** • Level ${levelInfo.level}\n` +
        `${progressBar} ${levelInfo.xp}/${levelInfo.xpNeeded} XP\n` +
        `Total XP: ${levelInfo.totalXp.toLocaleString()}`;
}
export function generateProgressBar(percentage, length = 10) {
    const filled = Math.floor((percentage / 100) * length);
    const empty = length - filled;
    return `[${"█".repeat(filled)}${"░".repeat(empty)}]`;
}
export function getPositionSuffix(position) {
    const j = position % 10;
    const k = position % 100;
    if (j === 1 && k !== 11) {
        return position + "st";
    }
    if (j === 2 && k !== 12) {
        return position + "nd";
    }
    if (j === 3 && k !== 13) {
        return position + "rd";
    }
    return position + "th";
}
