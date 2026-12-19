class CacheService {
    constructor(config = {}) {
        this.cache = new Map();
        this.config = {
            ttl: config.ttl || 5 * 60 * 1000,
            maxSize: config.maxSize || 1000,
        };
        setInterval(() => this.cleanupExpired(), 60 * 1000);
    }
    static getInstance(config) {
        if (!CacheService.instance) {
            CacheService.instance = new CacheService(config);
        }
        return CacheService.instance;
    }
    set(key, value, ttl) {
        if (this.cache.size >= this.config.maxSize) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey) {
                this.cache.delete(firstKey);
            }
        }
        const expiry = Date.now() + (ttl || this.config.ttl);
        this.cache.set(key, { value, expiry });
    }
    get(key) {
        const item = this.cache.get(key);
        if (!item) {
            return null;
        }
        if (Date.now() > item.expiry) {
            this.cache.delete(key);
            return null;
        }
        return item.value;
    }
    has(key) {
        const item = this.cache.get(key);
        if (!item) {
            return false;
        }
        if (Date.now() > item.expiry) {
            this.cache.delete(key);
            return false;
        }
        return true;
    }
    delete(key) {
        return this.cache.delete(key);
    }
    clear() {
        this.cache.clear();
    }
    size() {
        return this.cache.size;
    }
    cleanupExpired() {
        const now = Date.now();
        const keysToDelete = [];
        for (const [key, item] of this.cache.entries()) {
            if (now > item.expiry) {
                keysToDelete.push(key);
            }
        }
        keysToDelete.forEach((key) => this.cache.delete(key));
    }
    getStats() {
        return {
            size: this.cache.size,
            maxSize: this.config.maxSize,
            ttl: this.config.ttl,
        };
    }
    async getOrSet(key, factory, ttl) {
        const cached = this.get(key);
        if (cached !== null) {
            return cached;
        }
        const value = await factory();
        this.set(key, value, ttl);
        return value;
    }
}
export const cacheService = CacheService.getInstance();
