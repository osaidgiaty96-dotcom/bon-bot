// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const { Module } = require("../main");
const context = require("../core/context");
const hatchery = require("../core/session/hatchery");
const { isLocalSession, cleanNumber } = require("../core/session/terminal-login");
const { helpPrefix } = require("../core/plugins/registry");
const { getString } = require("./utils/lang");
const Lang = getString("hatch");

const WIZARD_TTL_MS = 3 * 60 * 1000;
const wizards = new Map();

const p = (text) => text.replaceAll("{p}", helpPrefix());
const isPhoneNumber = (digits) => digits.length >= 7 && digits.length <= 15;
const currentBot = () => context.current()?.bot || null;
const wizardKey = (m) => `${currentBot()?.sessionId || ""}|${m.jid}`;

function wizardFor(m) {
  const key = wizardKey(m);
  const state = wizards.get(key);
  if (state && Date.now() - state.at > WIZARD_TTL_MS) wizards.delete(key);
  return wizards.get(key) || null;
}

const setWizard = (m, step, extra = {}) => wizards.set(wizardKey(m), { step, at: Date.now(), ...extra });
const clearWizard = (m) => wizards.delete(wizardKey(m));

function describeBot(bot, index) {
  const linked = bot.authState?.hasAccountId?.();
  const number = linked ? `+${bot.authState.getAccountId()}` : Lang.NOT_LINKED;
  const status = bot.hatch ? Lang.LINKING : bot.isConnected ? Lang.ONLINE : Lang.OFFLINE;
  const source = hatchery.isHatchedId(bot.sessionId)
    ? Lang.SRC_HATCHED
    : isLocalSession(bot.sessionId)
      ? Lang.SRC_TERMINAL
      : Lang.SRC_WEB;
  return Lang.LIST_ITEM.format(index + 1, number, status, source);
}

// The code message, with one-tap copy. He wants two targets: the number and the
// code. One message with both buttons is tried first; if the client refuses two
// copy buttons in one message, each goes in its own message with its own button.
// Whatever happens, both values still go out as plain lines he can select.
async function sendCodeWithCopy(parent, jid, { code, number }) {
  if (!parent?.sock || !parent.isConnected) return false;
  const ui = require("../core/ui");
  const numberLabel = Lang.CODE_COPY_NUMBER || "نسخ الرقم";
  const codeLabel = Lang.CODE_COPY_BTN || "نسخ الكود";
  const send = async (buttons, text) => {
    await parent.inSession(() =>
      ui.sendInteractive(parent.sock, jid, { title: text, footer: "", buttons }, { quoted: null }),
    );
  };
  const copy = (value) => ({
    name: "copy_code",
    buttonParamsJson: JSON.stringify({ copy_code: value }),
  });
  const copyAlt = (label, value) => ({
    name: "cta_copy",
    buttonParamsJson: JSON.stringify({ display_text: label, copy_code: value }),
  });

  // both targets in one message
  try {
    await send([copy(number), copy(code)], `${number}\n${code}\n\n${numberLabel} · ${codeLabel}`);
    console.log("[pair] number and code sent with two copy buttons");
    return true;
  } catch (error) {
    console.error("[pair] two copy buttons refused:", error.message);
  }

  // one message each, number first then the code
  let sentAny = false;
  for (const [label, value] of [
    [numberLabel, number],
    [codeLabel, code],
  ]) {
    let sent = false;
    for (const button of [copy(value), copyAlt(label, value)]) {
      try {
        await send([button], `${value}\n\n${label}`);
        sent = true;
        sentAny = true;
        console.log(`[pair] ${label} sent with the ${button.name} button`);
        break;
      } catch (error) {
        console.error(`[pair] ${button.name} refused for ${label}:`, error.message);
      }
    }
    if (!sent) console.error(`[pair] no copy button accepted for ${label}`);
  }
  return sentAny;
}

// replies go through whichever socket the requesting bot has now, it may reconnect mid-link
function replier(parent, jid) {
  return async (content) => {
    if (!parent.sock || !parent.isConnected) return null;
    return await parent.inSession(() => parent.sock.sendMessage(jid, content));
  };
}

async function begin(m, method) {
  const parent = currentBot();
  const manager = parent?.manager;
  if (!manager) return await m.sendReply(Lang.FAILED);
  if (hatchery.isHatching()) return await m.sendReply(p(Lang.BUSY));
  if (method.type === "pairing" && hatchery.findBotByNumber(manager, method.number)) {
    return await m.sendReply(Lang.ALREADY_RUNNING.format(method.number));
  }

  const send = replier(parent, m.jid);
  let lastQr = null;
  let qrCount = 0;
  const dropLastQr = async () => {
    if (!lastQr) return;
    await send({ delete: lastQr }).catch(() => {});
    lastQr = null;
  };

  const report = async (event, data) => {
    if (event === "qr") {
      qrCount++;
      const image = await hatchery.qrPng(data.qr);
      const sent = await send({ image, caption: `${Lang.QR_CAPTION.format(qrCount)}\n\n${p(Lang.CANCEL_HINT)}` });
      await dropLastQr();
      lastQr = sent?.key || null;
    } else if (event === "code") {
      await send({ text: `${Lang.CODE_INTRO.format(data.number)}\n\n${p(Lang.CANCEL_HINT)}` });
      // One tap for each value: the number and the code, each on its own copy
      // button, with the plain lines as the fallback when no button renders.
      const copied = await sendCodeWithCopy(parent, m.jid, { code: data.code, number: data.number });
      if (!copied) await send({ text: `${data.number}\n${data.code}` });
    } else if (event === "linked") {
      await dropLastQr();
      await send({ text: p(Lang.LINKED.format(data.number)) + (data.saved ? "" : `\n\n${Lang.NOT_SAVED}`) });
    } else if (event === "failed") {
      await dropLastQr();
      const text = {
        timeout: Lang.TIMEOUT,
        duplicate: Lang.DUPLICATE,
        pairing: Lang.PAIR_FAILED,
        "pairing-limit": Lang.PAIR_LIMITED,
        cancelled: null,
      }[data.reason];
      if (text !== null) await send({ text: p(text ?? Lang.FAILED) });
    }
  };

  await m.sendReply(Lang.STARTING);
  try {
    await hatchery.startHatch({ manager, method, report });
  } catch (error) {
    if (error.code === "BUSY") return await m.sendReply(p(Lang.BUSY));
    throw error;
  }
}

async function list(m) {
  const manager = currentBot()?.manager;
  if (!manager) return await m.sendReply(Lang.FAILED);
  const lines = [...manager.bots.values()].map(describeBot);
  return await m.sendReply(`${Lang.LIST_HEADER}\n\n${lines.join("\n")}\n\n${p(Lang.LIST_FOOTER)}`);
}

async function remove(m, arg) {
  const self = currentBot();
  const manager = self?.manager;
  if (!manager) return await m.sendReply(Lang.FAILED);
  const bots = [...manager.bots.values()];
  const digits = cleanNumber(arg);
  if (!digits) return await m.sendReply(p(Lang.REMOVE_USAGE));
  // a short number is a list position, a long one a phone number
  const target =
    digits.length <= 3
      ? bots[parseInt(digits, 10) - 1]
      : bots.find((b) => b.authState?.hasAccountId?.() && b.authState.getAccountId() === digits);
  if (!target) return await m.sendReply(p(Lang.NO_SUCH_BOT));
  if (!hatchery.isHatchedId(target.sessionId)) return await m.sendReply(Lang.NOT_HATCHED);

  const number = target.authState?.hasAccountId?.() ? target.authState.getAccountId() : null;
  // removing the bot that is answering: reply while its socket is still up
  await m.sendReply(number ? Lang.REMOVED.format(number) : Lang.CANCELLED);
  await hatchery.removeHatched(manager, target);
}

Module(
  {
    pattern: "hatch(?: |$)(.*)",
    fromMe: true,
    desc: Lang.DESC,
    usage: Lang.USAGE,
    use: "system",
  },
  async (m, match) => {
    // a hatched number may belong to someone else: only SESSION bots manage the fleet
    if (hatchery.isHatchedId(currentBot()?.sessionId)) return await m.sendReply(Lang.MAIN_ONLY);
    const arg = (match[1] || "").trim();
    const [sub, ...rest] = arg.split(/\s+/);
    const word = (sub || "").toLowerCase();

    if (word === "list") return await list(m);
    if (word === "remove" || word === "del" || word === "delete") return await remove(m, rest.join(" "));
    if (word === "cancel" || word === "stop") {
      clearWizard(m);
      const stopped = await hatchery.cancelHatch();
      return await m.sendReply(stopped ? Lang.CANCELLED : Lang.NOTHING_TO_CANCEL);
    }

    if (hatchery.isHatching()) return await m.sendReply(p(Lang.BUSY));

    let action;
    const number = cleanNumber(word === "pair" || word === "code" ? rest.join("") : arg);
    if (word === "qr") action = { kind: "begin", method: { type: "qr" } };
    else if ((word === "pair" || word === "code") && !number) action = { kind: "ask-number" };
    else if (number) {
      if (!number) {
      return await m.sendReply(
        Lang.PAIR_NEED_NUMBER || "_ما قدرتش نقرا رقمك من الرسالة. كتب: .ربط 2126xxxxxxxx_",
      );
    }
    if (!isPhoneNumber(number)) return await m.sendReply(Lang.BAD_NUMBER);
      action = { kind: "begin", method: { type: "pairing", number } };
    } else if (arg) return await m.sendReply(p(Lang.USAGE_HINT));
    else action = { kind: "menu" };

    // anyone in a group could scan the qr, so the owner says yes first
    if (m.isGroup) {
      setWizard(m, "confirm", { action });
      return await m.sendReply(p(Lang.GROUP_CONFIRM));
    }
    return await proceed(m, action);
  }
);

// .ربط / .pair <number>: anyone can ask for a pairing code for their own number.
// Guarded: one request per sender per few minutes, one link at a time, a cap on
// how many linked bots this host carries, and a log line for every request.
// The number to pair when he types .ربط alone: his own, read from the message.
// WhatsApp now sends some chats under a lid, so the phone jid is taken from
// whichever field still carries it, never guessed from a lid's digits.
function senderNumber(m) {
  const key = m?.data?.key || {};
  const candidates = [m?.sender, key.remoteJidAlt, key.participantAlt, m?.jid];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /@s\.whatsapp\.net$/i.test(candidate)) {
      const digits = cleanNumber(candidate.split("@")[0].replace(/[^0-9]/g, ""));
      if (digits.length >= 7 && digits.length <= 15) return digits;
    }
  }
  return "";
}

const PAIR_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_LINKED_BOTS = 10;
const pairRequests = new Map();

Module(
  {
    pattern: "(?:ربط|pair) ?(.*)",
    use: "utility",
    desc: Lang.PAIR_DESC,
    usage: Lang.PAIR_USAGE,
  },
  async (m, match) => {
    // .ربط alone pairs the sender's own number, straight away, no question asked
    const typed = String(match[1] || "").replace(/[^0-9]/g, "");
    const number = typed ? cleanNumber(typed) : senderNumber(m);
    console.log(
      `[pair] request from ${m.sender || m.jid} for ${number || "(no number)"}${typed ? "" : " (own number)"}`,
    );
    // open to members: he accepted the cost, so the guards below are the only
    // limits. PAIR_OPEN=false is the kill switch if it ever needs closing again.
    if (process.env.PAIR_OPEN === "false") {
      return await m.sendReply(
        Lang.PAIR_OFF ||
          "_الأمر هذا مسدود مؤقتاً حتى نتأكد أنه ما كيأثرش على اتصال البوت._",
      );
    }
    // the number this bot already runs as can never be paired as a second device
    const own = currentBot()?.authState?.hasAccountId?.() ? currentBot().authState.getAccountId() : null;
    if (own && number === own) {
      return await m.sendReply(
        Lang.PAIR_SELF || "_هادا هو الرقم اللي كيخدم بيه البوت. عطي رقم آخر._",
      );
    }
    if (!isPhoneNumber(number)) return await m.sendReply(Lang.BAD_NUMBER);

    const last = pairRequests.get(m.sender || m.jid) || 0;
    if (Date.now() - last < PAIR_COOLDOWN_MS) {
      const wait = Math.ceil((PAIR_COOLDOWN_MS - (Date.now() - last)) / 60000);
      return await m.sendReply((Lang.PAIR_COOLDOWN || "_استنى {} دقيقة وعاود._").replace("{}", String(wait)));
    }

    const manager = currentBot()?.manager;
    if (!manager) return await m.sendReply(Lang.FAILED);
    if (hatchery.findBotByNumber(manager, number)) {
      return await m.sendReply(Lang.ALREADY_RUNNING.format(number));
    }
    const linked = [...manager.bots.values()].filter((b) => hatchery.isHatchedId(b.sessionId)).length;
    if (linked >= MAX_LINKED_BOTS) {
      return await m.sendReply(Lang.PAIR_LIMIT || "_وصلنا للحد الأقصى ديال الأرقام المربوطة على هاد السيرفر._");
    }

    pairRequests.set(m.sender || m.jid, Date.now());
    // The pairing runs on its own socket with its own 5 minute timeout, so a
    // failure there cannot touch the session that is answering. This wrapper is
    // the last wall: whatever it throws, the reply goes out and the process
    // keeps running; and it can never hang the handler for longer than a minute.
    try {
      return await Promise.race([
        begin(m, { type: "pairing", number }),
        new Promise((resolve) =>
          setTimeout(() => {
            console.error("[pair] start did not return within 60s");
            resolve(null);
          }, 60000).unref?.(),
        ),
      ]);
    } catch (error) {
      console.error("[pair] failed:", error.message);
      try {
        return await m.sendReply(Lang.PAIR_FAILED);
      } catch (replyError) {
        console.error("[pair] could not even reply:", replyError.message);
        return null;
      }
    }
  }
);

async function proceed(m, action) {
  if (action.kind === "begin") {
    clearWizard(m);
    return await begin(m, action.method);
  }
  if (action.kind === "ask-number") {
    setWizard(m, "number");
    return await m.sendReply(Lang.ASK_NUMBER);
  }
  setWizard(m, "method");
  return await m.sendReply(Lang.MENU);
}

Module({ on: "text", fromMe: true }, async (m) => {
  if (!m.fromOwner || m.fromBot) return;
  const state = wizardFor(m);
  if (!state) return;
  const text = String(m.text || "").trim();
  const lower = text.toLowerCase();

  if (lower === "cancel" || lower === Lang.CANCEL_WORD.toLowerCase()) {
    clearWizard(m);
    return await m.sendReply(Lang.CANCELLED);
  }

  if (state.step === "confirm") {
    if (lower !== "yes" && lower !== "y" && lower !== Lang.YES_WORD.toLowerCase()) return;
    if (hatchery.isHatching()) {
      clearWizard(m);
      return await m.sendReply(p(Lang.BUSY));
    }
    return await proceed(m, state.action);
  }

  if (state.step === "method") {
    if (lower === "1" || lower === "qr") {
      clearWizard(m);
      return await begin(m, { type: "qr" });
    }
    if (lower === "2" || lower === "pair" || lower === "code") {
      setWizard(m, "number");
      return await m.sendReply(Lang.ASK_NUMBER);
    }
    return;
  }

  if (state.step === "number") {
    if (!/^\+?[\d\s()-]+$/.test(text)) return;
    const number = cleanNumber(text);
    if (!isPhoneNumber(number)) return await m.sendReply(Lang.BAD_NUMBER);
    clearWizard(m);
    return await begin(m, { type: "pairing", number });
  }
});
