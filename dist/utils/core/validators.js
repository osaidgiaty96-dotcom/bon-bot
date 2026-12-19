export class Validators {
    static isJSON(str) {
        if (typeof str !== "string")
            return false;
        try {
            const parsed = JSON.parse(str);
            return typeof parsed === "object" && parsed !== null;
        }
        catch {
            return false;
        }
    }
    static isURL(str) {
        if (typeof str !== "string")
            return false;
        try {
            const url = new URL(str);
            return url.protocol === "http:" || url.protocol === "https:";
        }
        catch {
            return false;
        }
    }
    static isEmail(str) {
        if (typeof str !== "string")
            return false;
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(str);
    }
    static isEmpty(value) {
        if (value === null || value === undefined)
            return true;
        if (typeof value === "string")
            return value.trim().length === 0;
        if (Array.isArray(value))
            return value.length === 0;
        if (typeof value === "object")
            return Object.keys(value).length === 0;
        return false;
    }
    static isNumeric(value) {
        if (typeof value === "number")
            return !isNaN(value) && isFinite(value);
        if (typeof value === "string")
            return /^\d+(\.\d+)?$/.test(value);
        return false;
    }
    static isPhoneNumber(str) {
        if (typeof str !== "string")
            return false;
        const cleaned = str.replace(/[\s\-\(\)]/g, "");
        return /^\+?\d{10,15}$/.test(cleaned);
    }
    static isAlphanumeric(str) {
        if (typeof str !== "string")
            return false;
        return /^[a-zA-Z0-9]+$/.test(str);
    }
    static isArrayOf(value, validator) {
        return Array.isArray(value) && value.every(validator);
    }
    static isInRange(value, min, max) {
        return typeof value === "number" && value >= min && value <= max;
    }
}
