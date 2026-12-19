import FormData from "form-data";
import { BaseHTTPClient } from "../../core/base-http-client.js";
export class TraceMoeScraper extends BaseHTTPClient {
    constructor() {
        super({
            baseURL: "https://api.trace.moe",
            timeout: 30000,
            maxRetries: 2,
        });
        this.baseUrl = "https://api.trace.moe";
    }
    async searchByImage(imageBuffer, cutBorders = true) {
        try {
            const form = new FormData();
            form.append("image", imageBuffer, {
                filename: "image.jpg",
                contentType: "image/jpeg",
            });
            const params = new URLSearchParams();
            if (cutBorders) {
                params.append("cutBorders", "1");
            }
            const url = `${this.baseUrl}/search?${params.toString()}`;
            const response = await this.client.post(url, form, {
                headers: {
                    ...form.getHeaders(),
                },
            });
            return response.data;
        }
        catch (error) {
            throw new Error(`TraceMoe search failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async searchByUrl(imageUrl, cutBorders = true) {
        try {
            const params = new URLSearchParams();
            params.append("url", imageUrl);
            if (cutBorders) {
                params.append("cutBorders", "1");
            }
            const url = `${this.baseUrl}/search?${params.toString()}`;
            const response = await this.client.get(url);
            return response.data;
        }
        catch (error) {
            throw new Error(`TraceMoe search failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async getAnilistInfo(anilistId) {
        try {
            const query = `
                query ($id: Int) {
                    Media(id: $id, type: ANIME) {
                        id
                        idMal
                        title {
                            romaji
                            english
                            native
                        }
                        synonyms
                        isAdult
                    }
                }
            `;
            const response = await this.client.post("https://graphql.anilist.co", {
                query,
                variables: { id: anilistId },
            });
            return response.data.data.Media;
        }
        catch (error) {
            throw new Error(`Failed to get Anilist info: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${minutes.toString().padStart(2, "0")}:${secs
            .toString()
            .padStart(2, "0")}`;
    }
    formatSimilarity(similarity) {
        return `${(similarity * 100).toFixed(2)}%`;
    }
}
