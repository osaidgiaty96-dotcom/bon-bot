// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const { antibot } = require("../../db/functions");
const { inSpamScope } = require("./scope");

const BOT_ID_PREFIXES = ["RGNK", "BAE5", "QUEEN"];

// The guard used to read the database for every message in a group before
// anything else happened, on a free host talking to a remote database. The
// message id tells us locally whether this can even be a bot: when it cannot,
// nothing is read at all. When it can, the list is cached for a minute.
const CACHE_TTL_MS = 60 * 1000;
let cache = { at: 0, jids: new Set() };
async function antibotJids() {
  if (Date.now() - cache.at < CACHE_TTL_MS) return cache.jids;
  const rows = await antibot.get();
  cache = { at: Date.now(), jids: new Set(rows.map((data) => data.jid)) };
  return cache.jids;
}

module.exports = async function antibotGuard(env, next) {
  if (inSpamScope(env)) {
    const { msg, sock, jid } = env;
    const looksLikeBot = !msg.key.fromMe && BOT_ID_PREFIXES.some((prefix) => String(msg.key.id || "").startsWith(prefix));
    if (!looksLikeBot) return await next();
    let antibotJidsSet;
    try {
      antibotJidsSet = await antibotJids();
    } catch (error) {
      console.error("[antibot] could not read the list:", error.message);
      return await next();
    }
    if (
      antibotJidsSet.has(jid)
    ) {
      const metadata = await sock.groupMetadata(jid);
      const admins = metadata.participants.filter((v) => v.admin).map((x) => x.id);
      const senderJid = msg.key.participant || msg.key.participantAlt;
      if (!admins.includes(senderJid)) {
        await sock.sendMessage(
          jid,
          { text: `_Bot detected!_`, mentions: [senderJid] },
          { quoted: msg },
        );
        await sock.groupParticipantsUpdate(jid, [senderJid], "remove");
      }
    }
  }
  await next();
};
