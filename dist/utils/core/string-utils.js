export class StringUtils {
    static levenshteinDistance(str1, str2) {
        const len1 = str1.length;
        const len2 = str2.length;
        const dp = Array(len1 + 1)
            .fill(null)
            .map(() => Array(len2 + 1).fill(0));
        for (let i = 0; i <= len1; i++) {
            dp[i][0] = i;
        }
        for (let j = 0; j <= len2; j++) {
            dp[0][j] = j;
        }
        for (let i = 1; i <= len1; i++) {
            for (let j = 1; j <= len2; j++) {
                if (str1[i - 1] === str2[j - 1]) {
                    dp[i][j] = dp[i - 1][j - 1];
                }
                else {
                    dp[i][j] =
                        Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]) + 1;
                }
            }
        }
        return dp[len1][len2];
    }
    static similarity(str1, str2) {
        const longer = str1.length > str2.length ? str1 : str2;
        const shorter = str1.length > str2.length ? str2 : str1;
        if (longer.length === 0) {
            return 100.0;
        }
        const distance = this.levenshteinDistance(longer.toLowerCase(), shorter.toLowerCase());
        return ((longer.length - distance) / longer.length) * 100;
    }
    static findSimilar(input, candidates, threshold = 50, maxResults = 3) {
        const results = candidates
            .map((candidate) => ({
            text: candidate,
            similarity: this.similarity(input, candidate),
        }))
            .filter((result) => result.similarity >= threshold)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, maxResults);
        return results;
    }
    static startsWithAny(str, prefixes) {
        return prefixes.some((prefix) => str.startsWith(prefix));
    }
    static removePrefix(str, prefix) {
        if (str.startsWith(prefix)) {
            return str.slice(prefix.length);
        }
        return str;
    }
    static capitalize(str) {
        if (!str)
            return str;
        return str.charAt(0).toUpperCase() + str.slice(1);
    }
    static truncate(str, maxLength, suffix = "...") {
        if (str.length <= maxLength)
            return str;
        return str.slice(0, maxLength - suffix.length) + suffix;
    }
}
