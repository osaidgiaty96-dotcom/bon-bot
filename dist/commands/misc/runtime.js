import { Formatters } from "../../utils/core/index.js";
import { getLogicalUptimeSeconds } from "../../core/runtime/index.js";
export default {
    name: "runtime",
    alias: ["rtime", "uptime"],
    category: "misc",
    description: "See the running time of the bot",
    async run({ Chisato, from, message }) {
        const time = getLogicalUptimeSeconds();
        await Chisato.sendText(from, `This bot has been running for ${Formatters.runtime(time)}`, message);
    },
};
