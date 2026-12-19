import { messages } from "../../libs/werewolf/i18n.js";
import { getGame } from "../../libs/werewolf/index.js";
import { handleStart, handleJoin, handleLeave, handlePlayers, handleBegin, handleLang, handleHelp } from "../../libs/werewolf/handlers/lobby.js";
import { handleKill, handleCheck, handleSave, handlePoison, handleHeal, handleProtect, handleShoot } from "../../libs/werewolf/handlers/night.js";
import { handleVote, handleStatus, handleEnd } from "../../libs/werewolf/handlers/day.js";
const HANDLERS = {
    start: handleStart,
    join: handleJoin,
    leave: handleLeave,
    players: handlePlayers,
    begin: handleBegin,
    lang: handleLang,
    kill: handleKill,
    check: handleCheck,
    save: handleSave,
    poison: handlePoison,
    heal: handleHeal,
    protect: handleProtect,
    shoot: handleShoot,
    vote: handleVote,
    status: handleStatus,
    end: handleEnd,
    help: handleHelp,
};
export default {
    name: "werewolf",
    alias: ["ww", "werwolf"],
    category: "games",
    description: "Werewolf / Mafia game for groups",
    async run(ctx) {
        const { Chisato, from, message, args } = ctx;
        const sub = (args?.[0] ?? "help").toLowerCase();
        const handler = HANDLERS[sub];
        if (!handler) {
            const game = getGame(from);
            const m = messages(game?.lang ?? "id");
            await Chisato.sendText(from, m.unknownSub(sub), message);
            return;
        }
        return handler(ctx);
    },
};
