import { BaseHTTPClient } from "./core/base-http-client.js";
const httpClient = new BaseHTTPClient({
    timeout: 15000,
    maxRetries: 3,
    retryDelay: 1000,
});
export const getBuffer = async (url, options) => {
    try {
        return await httpClient["getBuffer"](url, options);
    }
    catch (error) {
        throw new Error(`Failed to fetch buffer: ${error instanceof Error ? error.message : String(error)}`);
    }
};
