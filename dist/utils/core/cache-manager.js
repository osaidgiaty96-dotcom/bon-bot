export class CacheManager {
    constructor(config = {}) {
        this.cleanupInterval = null;
        this.cache = new Map();
        this.config = {
            defaultTTL: config.defaultTTL || 5 * 60 * 1000,
            maxEntries: config.maxEntries || 1000,
            enableLogging: config.enableLogging || false,
        };
        this.startCleanup();
    }
    set(key, value, ttl) {
        if (this.cache.size >= this.config.maxEntries) {
            this.cleanup();
        }
        const entry = {
            data: value,
            timestamp: Date.now(),
            ttl: ttl || this.config.defaultTTL,
        };
        this.cache.set(key, entry);
        if (this.config.enableLogging) {
            console.log(`[Cache] Set: ${key} (TTL: ${entry.ttl}ms)`);
        }
    }
    get(key) {
        const entry = this.cache.get(key);
        if (!entry) {
            if (this.config.enableLogging) {
                console.log(`[Cache] Miss: ${key}`);
            }
            return null;
        }
        const now = Date.now();
        const age = now - entry.timestamp;
        if (age > entry.ttl) {
            this.cache.delete(key);
            if (this.config.enableLogging) {
                console.log(`[Cache] Expired: ${key}`);
            }
            return null;
        }
        if (this.config.enableLogging) {
            console.log(`[Cache] Hit: ${key} (Age: ${age}ms)`);
        }
        return entry.data;
    }
    has(key) {
        return this.get(key) !== null;
    }
    delete(key) {
        const deleted = this.cache.delete(key);
        if (deleted && this.config.enableLogging) {
            console.log(`[Cache] Deleted: ${key}`);
        }
        return deleted;
    }
    clear() {
        const size = this.cache.size;
        this.cache.clear();
        if (this.config.enableLogging) {
            console.log(`[Cache] Cleared ${size} entries`);
        }
    }
    getStats() {
        const now = Date.now();
        const entries = Array.from(this.cache.entries()).map(([key, entry]) => ({
            key,
            age: now - entry.timestamp,
            ttl: entry.ttl,
        }));
        return {
            size: this.cache.size,
            maxEntries: this.config.maxEntries,
            entries,
        };
    }
    cleanup() {
        const now = Date.now();
        let cleaned = 0;
        for (const [key, entry] of this.cache.entries()) {
            const age = now - entry.timestamp;
            if (age > entry.ttl) {
                this.cache.delete(key);
                cleaned++;
            }
        }
        if (cleaned > 0 && this.config.enableLogging) {
            console.log(`[Cache] Cleaned up ${cleaned} expired entries`);
        }
        if (this.cache.size >= this.config.maxEntries) {
            const entries = Array.from(this.cache.entries()).sort((a, b) => a[1].timestamp - b[1].timestamp);
            const toRemove = Math.ceil(this.config.maxEntries * 0.1);
            for (let i = 0; i < toRemove && i < entries.length; i++) {
                this.cache.delete(entries[i][0]);
            }
            if (this.config.enableLogging) {
                console.log(`[Cache] Removed ${toRemove} oldest entries`);
            }
        }
    }
    startCleanup() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
    }
    stopCleanup() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
    }
    async getOrSet(key, fetchFn, ttl) {
        const cached = this.get(key);
        if (cached !== null) {
            return cached;
        }
        const value = await fetchFn();
        this.set(key, value, ttl);
        return value;
    }
}
export const globalCache = new CacheManager({
    defaultTTL: 5 * 60 * 1000,
    maxEntries: 500,
    enableLogging: false,
});
