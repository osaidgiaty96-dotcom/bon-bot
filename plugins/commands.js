// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const { commands, Module } = require("../main");
const { VERSION } = require("../config");
const config = require("../config");
const { helpPrefix, commandName } = require("../core/plugins/registry");
const commandNumbers = require("../core/plugins/numbers");
const os = require("os");
const path = require("path");
const fs = require("fs");
const { saveMedia, loadMedia, mediaRef, MAX_MEDIA_BYTES } = require("../core/db/models/media");
const { bytesToSize } = require("./utils/misc");
const { setVar } = require("./manage");
const { getTotalUserCount } = require("../core/store");
const { parseAliveMessage, sendAliveMessage } = require("./utils/alive-parser");
const { getString } = require("./utils/lang");
const { sendQuickReplies } = require("./utils/quick");
const Lang = getString("commands");

// the styled menu card: a boxed information block, in Arabic, with his own name.
// Everything here is real: the uptime and the speed come from this process and
// from the message being answered, not from a fixed string.
const pad2 = (n) => String(n).padStart(2, "0");
// Arabic counts change the word: 1 يوم, 2 يومان, 3-10 أيام, 11+ يوم
function arCount(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}
function menuUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const parts = [];
  if (d) parts.push(arCount(d, "يوم", "يومان", "أيام", "يوم"));
  if (h) parts.push(arCount(h, "ساعة", "ساعتان", "ساعات", "ساعة"));
  if (!d && (m || !h)) parts.push(arCount(m, "دقيقة", "دقيقتان", "دقائق", "دقيقة"));
  return parts.join(" و");
}
// No box drawing and no vertical bars: Arabic is right to left, so frame
// characters land on the wrong side and read as stray lines. One line per item,
// an emoji at the start, the label in Arabic, the value after it.
function menuCard({ botName, owner, version, commandCount, sectionCount, speedText, channel = "" }) {
  const now = new Date();
  const date = `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`;
  const time = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  return [
    `*${botName}*`,
    "",
    `👤 ${Lang.MENU_L_DEV || "المطور"} : ${owner}`,
    `📅 ${Lang.MENU_L_DATE || "التاريخ"} : ${date}`,
    `🕒 ${Lang.MENU_L_TIME || "الوقت"} : ${time}`,
    `⏱️ ${Lang.MENU_L_UP || "التشغيل"} : ${menuUptime(process.uptime())}`,
    `⚡ ${Lang.MENU_L_SPEED || "السرعة"} : ${speedText}`,
    `📦 ${Lang.MENU_L_CMDS || "الأوامر"} : ${commandCount}`,
    `🗂️ ${Lang.MENU_L_SECTIONS || "الأقسام"} : ${sectionCount}`,
    `🏷️ ${Lang.MENU_L_VERSION || "الإصدار"} : v${version}`,
    ...(channel ? [`📢 ${Lang.MENU_L_CHANNEL || "القناة"} : ${channel}`] : []),
    "",
    Lang.MENU_CARD_HINT || "👇 اختار من الأزرار",
  ].join("\n");
}

// a single channel button under the menu, as a real tap target
async function sendChannelButton(message) {
  if (!config.SUPPORT_GROUP) return;
  if (!require("../core/ui").enabled()) return;
  try {
    await message.sendButtons({
      text: Lang.MENU_CHANNEL || "قناة البوت",
      footer: config.SUPPORT_GROUP,
      buttons: [{ text: Lang.MENU_CHANNEL || "قناة البوت", url: config.SUPPORT_GROUP }],
    });
  } catch (error) {
    console.error("[menu] channel button failed:", error.message);
  }
}
// one emoji per section, so the list rows are quick to scan
const SECTION_EMOJI = {
  download: "📥",
  ai: "🤖",
  converters: "🔄",
  edit: "🎨",
  group: "👥",
  misc: "🧩",
  owner: "👑",
  search: "🔍",
  settings: "⚙️",
  system: "🛠️",
  utility: "🧰",
  whatsapp: "💬",
  game: "🎮",
};

const category = (use) => Lang[`CAT_${use.toUpperCase()}`] || use;

// A list row and a command line only have room for two words: his words, not a
// sentence. The curated ones are the commands he actually uses; everything else
// is cut down from its own description so no line turns into a paragraph.
const SHORT_DESC = {
  menu: "قائمة الأوامر",
  help: "مساعدة",
  info: "تفاصيل الأمر",
  play: "تحميل أغنية",
  song: "أغنية",
  video: "فيديو",
  ytmp3: "أغنية MP3",
  ytmp4: "فيديو MP4",
  instagram: "من إنستغرام",
  facebook: "من فيسبوك",
  tiktok: "من تيك توك",
  twitter: "من تويتر",
  spotify: "من سبوتيفاي",
  sticker: "ستيكر",
  take: "ستيكر من صورة",
  toimg: "صورة من ستيكر",
  ai: "ذكاء اصطناعي",
  chatbot: "شات بوت",
  pin: "بينتريس",
  settings: "الإعدادات",
  dev: "المطور",
  channel: "القناة",
  alive: "اختبار الحياة",
  ping: "السرعة",
  games: "الألعاب",
  pdf: "PDF",
  tts: "صوت",
  vv: "فتح المشاهدة مرة",
  tagall: "منشن الكل",
  kick: "طرد عضو",
  add: "إضافة عضو",
  promote: "ترقية عضو",
  demote: "تنزيل عضو",
  mute: "كتم المجموعة",
  unmute: "فتح المجموعة",
  antilink: "حماية الروابط",
  restart: "إعادة التشغيل",
  update: "تحديث البوت",
};
// one clause, at most three words, never longer than the room in a row
function tinyDesc(text) {
  let t = String(text || "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.۔]+$/, "");
  if (!t) return "";
  t = t.split(/[،:؛()\[\]]|\s[-–—]\s/)[0].trim();
  const words = t.split(" ").filter(Boolean).slice(0, 3);
  t = words.join(" ");
  return t.length > 30 ? t.slice(0, 29).trim() + "…" : t;
}
const shortDesc = (name, desc) => SHORT_DESC[String(name || "").toLowerCase()] || tinyDesc(desc);
// a list row title is cut at 24 characters by WhatsApp, so it is cut here first
const rowTitle = (text) => {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  return t.length > 24 ? t.slice(0, 23).trim() + "…" : t;
};


const formatUsage = (name, usage) => {
  const p = helpPrefix();
  const text = usage.replaceAll("{p}", p).replace(/^\./gm, p);
  if (/^[.{]/.test(usage.trim())) return text;
  return text.toLowerCase().startsWith(`${name} `) ? `${p}${text}` : `${p}${name} ${text}`;
};

const retrieveCommandDetails = (name) => {
  const foundCommand = commands.find(
    (cmd) => cmd.pattern && commandName(cmd) === name.toLowerCase()
  );
  if (!foundCommand) return null;
  return {
    name: name.toLowerCase(),
    ...foundCommand,
    adminOnly: foundCommand.adminOnly,
  };
};

Module(
  {
    pattern: "info ?(.*)",
    desc: Lang.INFO_DESC,
  },
  async (message, args) => {
    const requested = args[1]?.trim();
    if (!requested) {
      return await message.sendReply(
        Lang.INFO_NEED.format(helpPrefix())
      );
    }

    const commandDetails = retrieveCommandDetails(requested);
    if (!commandDetails) {
      return await message.sendReply(
        Lang.INFO_NOT_FOUND.format(requested)
      );
    }

    let infoMessage = Lang.INFO_HEADER;
    infoMessage += Lang.INFO_COMMAND.format(commandDetails.name);
    const description = Lang.INFO_DESCRIPTION.format(commandDetails.desc || Lang.NA);
    infoMessage += description;
    const owner = Lang.INFO_OWNER.format(
      commandDetails.fromMe
        ? Lang.YES
        : commandDetails.adminOnly
          ? Lang.INFO_OWNER_OR_ADMINS.replaceAll("{p}", helpPrefix())
          : Lang.NO
    );
    infoMessage += owner;
    const type = commandDetails.use ? Lang.INFO_TYPE.format(category(commandDetails.use)) : "";
    infoMessage += type;
    const usage = commandDetails.usage ? formatUsage(commandDetails.name, commandDetails.usage) : "";
    if (usage) infoMessage += Lang.INFO_USAGE.format(usage);
    const warning = commandDetails.warn ? Lang.INFO_WARNING.format(commandDetails.warn) : "";
    infoMessage += warning;

    await message.sendCard({
      blocks: [
        `## ${helpPrefix()}${commandDetails.name}`,
        (description + owner + type).trim(),
        usage && Lang.INFO_USAGE.format("").trim(),
        usage && { code: usage },
        warning && `> ${warning.trim()}`,
      ].filter(Boolean),
      text: infoMessage,
    });
    await sendQuickReplies(message, Lang.INFO_PICK || "أشياء أخرى:", [
      ["📋 القائمة", `${helpPrefix()}menu`],
      ["🎮 الألعاب", `${helpPrefix()}games`],
    ]);
  }
);

Module(
  {
    pattern: "list ?(.*)",
    excludeFromCommands: true,
  },
  async (message, args) => {
    const availableCommands = commands.filter(
      (cmd) => !cmd.excludeFromCommands && cmd.pattern
    );
    const totalCommandCount = availableCommands.length;

    const categorizedCommands = {};
    availableCommands.forEach((cmd) => {
      const category = cmd.use || "general";
      if (!categorizedCommands[category]) {
        categorizedCommands[category] = [];
      }
      const name = commandName(cmd);
      if (name) {
        categorizedCommands[category].push({
          name,
          desc: cmd.desc,
          usage: cmd.usage,
          warn: cmd.warn,
        });
      }
    });

    let responseMessage = Lang.LIST_TOTAL.format(totalCommandCount);
    const handlerPrefix = helpPrefix();
    const tables = [];

    for (const use in categorizedCommands) {
      responseMessage += Lang.LIST_CATEGORY.format(category(use).toUpperCase());
      tables.push({
        title: `*${category(use).toUpperCase()}*`,
        headers: [Lang.TABLE_COMMAND, Lang.TABLE_DESCRIPTION],
        rows: categorizedCommands[use].map((cmd) => [handlerPrefix + cmd.name, cmd.desc || Lang.NA]),
      });
      categorizedCommands[use].forEach((cmd) => {
        responseMessage += `• \`${handlerPrefix}${cmd.name}\`\n`;
        if (cmd.desc) responseMessage += Lang.LIST_DESC.format(cmd.desc);
        if (cmd.usage) responseMessage += Lang.LIST_USAGE.format(formatUsage(cmd.name, cmd.usage));
        if (cmd.warn) responseMessage += Lang.LIST_WARNING.format(cmd.warn);
        responseMessage += "\n";
      });
    }
    await message.sendTable({ title: Lang.LIST_TOTAL.format(totalCommandCount).trim(), tables, text: responseMessage });
  }
);

async function parseAlive(message, aliveMessage) {
  if (!aliveMessage) {
    const defaultAliveMessage = Lang.DEFAULT_ALIVE;
    return await message.sendReply(defaultAliveMessage);
  }

  if (aliveMessage.includes("$")) {
    const parsedMessage = await parseAliveMessage(aliveMessage, message);
    if (parsedMessage) {
      await sendAliveMessage(message, parsedMessage);
    } else {
      await message.sendReply(aliveMessage);
    }
  } else {
    await message.sendReply(aliveMessage);
  }
}

Module(
  {
    pattern: "alive",
    desc: Lang.ALIVE_DESC,
  },
  async (message, match) => {
    await parseAlive(message, config.ALIVE);
    await sendQuickReplies(message, Lang.ALIVE_PICK || "أشياء أخرى:", [
      ["📋 القائمة", `${helpPrefix()}menu`],
      ["📥 التحميل", `${helpPrefix()}menu download`],
    ]);
  }
);

Module(
  {
    pattern: "setalive ?(.*)",
    fromMe: true,
    desc: Lang.SETALIVE_DESC,
    usage: Lang.SETALIVE_USAGE,
    excludeFromCommands: true,
  },
  async (message, match) => {
    if (!match[1]) {
      return await message.sendReply(Lang.SETALIVE_SETUP.replaceAll("{p}", helpPrefix()));
    }

    const input = match[1].toLowerCase();

    if (input === "help") {
      const helpText = Lang.SETALIVE_HELP;

      return await message.sendReply(helpText);
    }

    if (input === "get") {
      const current = config.ALIVE;
      if (!current) {
        return await message.sendReply(
          Lang.ALIVE_NONE
        );
      }
      return await message.sendReply(
        Lang.ALIVE_CURRENT.format(current).replaceAll("{p}", helpPrefix())
      );
    }

    if (input === "del" || input === "delete") {
      await setVar("ALIVE", "");
      return await message.sendReply(
        Lang.ALIVE_DELETED
      );
    }

    const aliveMessage = match[1];
    if (aliveMessage.length > 2000) {
      return await message.sendReply(
        Lang.ALIVE_TOO_LONG
      );
    }

    await setVar("ALIVE", aliveMessage);
    return await message.sendReply(
      Lang.ALIVE_SET.format(aliveMessage).replaceAll("{p}", helpPrefix())
    );
  }
);

Module(
  {
    // the capture group is what makes a tapped button work: the button sends
    // ".menu sections" back as text, and without the group the handler never
    // sees the word, so it re-sent the card instead of the list
    pattern: "menu ?(.*)",
    use: "utility",
    desc: Lang.MENU_DESC,
  },
  async (message, match) => {
    // he asked for a heart on the message he sent, before the card goes out
    try {
      await message.react("🖤");
    } catch (error) {
      console.error("[menu] reaction failed:", error.message);
    }
    const stars = ["✦", "✯", "✯", "✰", "◬"];
    const star = stars[Math.floor(Math.random() * stars.length)];

    let types = [
      ...new Set(
        commands.filter((e) => e.pattern).map((e) => e.use || "general")
      ),
    ];

    let cmd_obj = {};
    for (const command of commands) {
      let type_det = command.use || "general";
      if (!cmd_obj[type_det]?.length) cmd_obj[type_det] = [];
      let cmd_name = commandName(command);
      if (cmd_name) cmd_obj[type_det].push(cmd_name);
    }

    const handlerPrefix = helpPrefix();
    // one line per command: the name he types, then the short Arabic description
    const descByName = {};
    for (const command of commands) {
      const name = commandName(command);
      if (!name) continue;
      descByName[name] = String(command.desc || "").replace(/\s+/g, " ").replace(/\.$/, "").trim();
    }
    // right-to-left safe: no box characters, one line per command. The invisible
    // RLM at the start of each line makes WhatsApp align the line to the right
    // even though the command itself is Latin.
    const RLM = "\u200F";
    const sectionBlock = (n) => {
      const rows = cmd_obj[n].map((x) => {
        const name = x.trim();
        const desc = shortDesc(name, descByName[name]);
        const number = commandNumbers.numberOf(name);
        // the number he can type, then the command, then the Arabic beside it
        return `${RLM}${number ? `${number}. ` : ""}${handlerPrefix}${name}${desc ? ` · ${desc}` : ""}`;
      });
      const count = rows.length;
      const emoji = SECTION_EMOJI[n] || "📂";
      const countWord = arCount(count, "أمر واحد", "أمران", "أوامر", "أمر");
      return `${RLM}${emoji} *${category(n)}* · ${countWord}\n\n${rows.join("\n")}`;
    };
    // the sections, numbered, so a number always identifies one: he taps a
    // button when the buttons render, and types the number when they do not
    const numbered = types.map((n, i) => ({
      index: i + 1,
      name: n,
      title: category(n),
      count: (cmd_obj[n] || []).length,
    }));
    const numberedText = numbered
      .map((sec) => `${SECTION_EMOJI[sec.name] || "📂"} ${sec.index}. ${sec.title} · ${sec.count}`)
      .join("\n");
    // .menu sections -> the numbered list; .menu 3 or .menu download -> that section
    const asked = String(match?.[1] || "").trim().toLowerCase();
    if (asked) console.log(`[menu] requested: ${asked}`);
    if (asked === "rest" || asked === "باقي") {
      const tail = numbered.length > 10 ? numbered.slice(9) : [];
      return await message.client.sendMessage(message.jid, {
        text: tail.map((sec) => `${SECTION_EMOJI[sec.name] || "📂"} ${sec.index}. ${sec.title} · ${handlerPrefix}menu ${sec.index}`).join("\n"),
      });
    }
    // the sections screen: one list message whose single button opens the sheet,
    // the same kind of message the settings screen uses. A list is reliable up to
    // about ten rows, so eight sections plus the developer and channel rows.
    const sendSectionsList = async () => {
      const limit = config.SUPPORT_GROUP ? 8 : 9;
      const head = numbered.length > limit ? numbered.slice(0, limit - 1) : numbered;
      const rest = numbered.slice(head.length);
      const rows = head.map((sec) => ({
        title: rowTitle(`${SECTION_EMOJI[sec.name] || "✦"} ${sec.index}. ${sec.title}`),
        description: arCount(sec.count, "أمر واحد", "أمران", "أوامر", "أمر"),
        id: `${handlerPrefix}menu ${sec.index}`,
      }));
      if (rest.length) {
        rows.push({
          title: rowTitle(`➕ ${Lang.MENU_SECTIONS_REST || "باقي الأقسام"}`),
          description: arCount(rest.length, "قسم واحد", "قسمان", "أقسام", "قسم"),
          id: `${handlerPrefix}menu rest`,
        });
      }
      rows.push({
        title: `👤 ${Lang.MENU_BTN_DEV || "المطور"}`,
        description: Lang.MENU_DEV_ROW || "معلومات البوت والمطور",
        id: `${handlerPrefix}dev`,
      });
      if (config.SUPPORT_GROUP) {
        rows.push({
          title: `📢 ${Lang.MENU_CHANNEL || "قناة البوت"}`,
          description: Lang.MENU_CHANNEL_ROW || "تابع القناة",
          id: `${handlerPrefix}channel`,
        });
      }
      const body = Lang.MENU_SECTIONS_BODY || "اختار قسم وتشوف الأوامر ديالو:";
      return await message.sendList({
        header: Lang.MENU_SECTIONS_TITLE || "الأقسام",
        body,
        text: `${body}\n\n${numberedText}\n\n${hintLine}`,
        button: Lang.MENU_SECTIONS_BUTTON || "≡ فتح الأقسام",
        footer: config.SUPPORT_GROUP || "",
        sections: [{ title: Lang.MENU_SECTIONS_TITLE || "الأقسام", rows }],
      });
    };

    if (asked === "sections" || asked === "section" || asked === "الأقسام") {
      try {
        return await sendSectionsList();
      } catch (error) {
        console.error("[menu] section list failed, sending text:", error.message);
        return await message.client.sendMessage(message.jid, {
          text: `${numberedText}\n\n${hintLine}`,
        });
      }
    }
    const picked = asked
      ? /^\d+$/.test(asked)
        ? numbered[Number(asked) - 1]?.name || null
        : types.find((n) => String(n).toLowerCase() === asked || category(n).toLowerCase().includes(asked)) || null
      : null;
    const allSections = types.map(sectionBlock).join("\n\n");
    // the whole menu, every time: WhatsApp collapses a long message behind "read more"
    const final = picked ? sectionBlock(picked) : allSections;

    let cmdmenu = final.trim();
    const used = bytesToSize(os.freemem());
    const total = bytesToSize(os.totalmem());
    // never let a cold database hold the menu: if the count is slow, send the menu without it
    const totalUsers = await Promise.race([
      getTotalUserCount().catch(() => "?"),
      new Promise((resolve) => setTimeout(() => resolve("?"), 2500)),
    ]);
    const infoParts = config.BOT_INFO.split(";");
    const botName = infoParts[0] || Lang.MY_BOT;
    const botOwner = infoParts[1] || Lang.NA;
    const botVersion = VERSION;
    const imageSetting = infoParts[2] || "default";

    const fill = {
      name: botName,
      star,
      owner: botOwner,
      user: (message.senderName || "").replace(/[\r\n]+/gm, ""),
      mode: config.MODE,
      server: os.platform() === "linux" ? "Linux" : Lang.UNKNOWN_OS,
      used,
      total,
      users: totalUsers,
      version: botVersion,
      commands: cmdmenu,
    };
    const menu = Lang.MENU.replace(/\{(\w+)\}/g, (all, key) => (key in fill ? fill[key] : all));
    const menuFooter = Lang.MENU_FOOTER.replaceAll("{p}", handlerPrefix).replaceAll("{channel}", config.SUPPORT_GROUP || "");
    const menuText = `${menu}\n\n${menuFooter}`;
    // WhatsApp cuts image captions at about 1024 characters. If the whole menu fits,
    // it rides on the picture with the channel button. If it does not, the picture
    // carries a short header and the button, and the complete menu follows as one
    // long text message, which WhatsApp collapses behind "read more". Nothing is
    // ever truncated and the button is never dropped.
    let picture;
    try {
      const stored = mediaRef(imageSetting);
      picture =
        imageSetting === "default"
          ? await fs.promises.readFile(path.join(__dirname, "utils", "images", "default.png"))
          : stored
            ? (await loadMedia(stored))?.data
            : { url: imageSetting };
    } catch (error) {
      picture = null;
      console.error("[menu] picture could not be loaded:", error.message);
    }
    const media = picture && (Buffer.isBuffer(picture) ? picture : picture?.url ? { url: picture.url } : picture);
    // the reply time is real: it is measured from the incoming message
    const stampMs = Number(message.data?.messageTimestamp || 0) * 1000;
    const speedText = stampMs ? `${((Date.now() - stampMs) / 1000).toFixed(2)} ثانية` : "—";
    const commandCount = commands.filter((c) => c.pattern && !c.excludeFromCommands).length;
    const card = menuCard({
      botName,
      owner: botOwner,
      version: botVersion,
      commandCount,
      sectionCount: types.length,
      speedText,
    });
    // a real mention of the member who typed .menu: WhatsApp renders an @ only
    // when the number is in the message's mention list, so it goes in the send
    const mentionJid = message.sender || "";
    const mentionTag = mentionJid ? `@${String(mentionJid).split("@")[0]}` : message.senderName || "";
    const cardText = mentionTag ? `👋 ${mentionTag}\n\n${card}` : card;

    // three buttons, like the tidy menus he likes: the sections, the help, the developer
    // three buttons: the sections, the developer card, and the channel as a real
    // tap target (WhatsApp allows three, and the channel link is what he uses)
    const sectionReplies = [
      [`📋 ${Lang.MENU_BTN_SECTIONS || "الأقسام"}`, `${handlerPrefix}menu sections`],
      [`👤 ${Lang.MENU_BTN_DEV || "المطور"}`, `${handlerPrefix}dev`],
    ];
    const hintLine = Lang.MENU_CARD_HINT || "👇 اختار من الأزرار";

    if (!picked) {
      // The card, then the sections as the same kind of screen the settings use:
      // a list message whose one button opens the sheet. WhatsApp cannot put a
      // picture on a list message, so the picture is its own message and the list
      // follows it: same button, same mechanism as «≡ فتح الإعدادات».
      const fallback = `${cardText}\n\n${numberedText}\n\n${hintLine}`;
      // two buttons on the card, each of the kind that does the job:
      // «≡ فتح الأقسام» opens the section picker as a native sheet, and
      // «قناة البوت» is a real link button that opens the channel directly.
      const channelUrl = config.SUPPORT_GROUP || "";
      const sectionRows = numbered
        .slice(0, 10)
        .map((sec) => ({
          id: `${handlerPrefix}menu ${sec.index}`,
          title: rowTitle(`${SECTION_EMOJI[sec.name] || "✦"} ${sec.index}. ${sec.title}`),
          description: arCount(sec.count, "أمر واحد", "أمران", "أوامر", "أمر"),
        }));
      const buttons = [
        {
          name: "single_select",
          buttonParamsJson: JSON.stringify({
            title: Lang.MENU_SECTIONS_TITLE || "الأقسام",
            sections: [{ title: Lang.MENU_SECTIONS_TITLE || "الأقسام", rows: sectionRows }],
          }),
        },
      ];
      if (channelUrl) {
        buttons.push({
          name: "cta_url",
          buttonParamsJson: JSON.stringify({
            display_text: Lang.MENU_CHANNEL || "قناة البوت",
            url: channelUrl,
            merchant_url: channelUrl,
          }),
        });
      }
      let sentCard = false;
      try {
        await require("../core/ui").sendInteractive(
          message.client,
          message.jid,
          {
            title: cardText,
            footer: "",
            image: media,
            buttons,
            ...(mentionJid ? { contextInfo: { mentionedJid: [mentionJid] } } : {}),
          },
          { quoted: message.data }
        );
        sentCard = true;
      } catch (error) {
        console.error("[menu] the card with its two buttons was refused:", error.message);
      }
      if (!sentCard) {
        // fallback that keeps every part reachable: the picture and card as one
        // message, then the sections as the same list the settings screen uses
        try {
          await message.client.sendMessage(
            message.jid,
            media
              ? { image: media, caption: fallback, ...(mentionJid ? { mentions: [mentionJid] } : {}) }
              : { text: fallback, ...(mentionJid ? { mentions: [mentionJid] } : {}) }
          );
        } catch (error) {
          console.error("[menu] text fallback failed:", error.message);
        }
        try {
          await sendSectionsList();
        } catch (error) {
          console.error("[menu] the sections list failed:", error.message);
        }
      }
      return;
    }

    // one section: its commands, then the way back to the numbered list
    try {
      await message.client.sendMessage(message.jid, { text: final });
    } catch (error) {
      console.error("[menu] section text failed:", error.message);
    }
    if (picked) {
      // one section: the way back to the numbered list, as a button or as a line of text
      await sendQuickReplies(message, Lang.MENU_BACK || "ترجع للأقسام:", [
        ["📋 الأقسام", `${handlerPrefix}menu sections`],
      ]);
    }
  }
);
// the channel link, reachable from the sections list without putting a URL in the card
Module(
  {
    pattern: "channel",
    use: "utility",
    desc: Lang.CHANNEL_DESC || "رابط قناة البوت.",
  },
  async (message) => {
    if (!config.SUPPORT_GROUP) return await message.sendReply(Lang.NO_CHANNEL || "ما كايناش قناة مضبوطة.");
    return await message.sendReply(`${Lang.MENU_CHANNEL || "قناة البوت"}:\n${config.SUPPORT_GROUP}`);
  }
);

// the developer card: the same boxed style as the menu, without the command list
Module(
  {
    pattern: "dev",
    use: "utility",
    desc: Lang.DEV_DESC || "معلومات المطور والإصدار.",
  },
  async (message) => {
    const info = config.BOT_INFO.split(";");
    const stampMs = Number(message.data?.messageTimestamp || 0) * 1000;
    const speedText = stampMs ? `${((Date.now() - stampMs) / 1000).toFixed(2)} ثانية` : "—";
    const card = menuCard({
      botName: info[0] || Lang.MY_BOT,
      owner: info[1] || Lang.NA,
      version: VERSION,
      commandCount: commands.filter((c) => c.pattern && !c.excludeFromCommands).length,
      sectionCount: [...new Set(commands.filter((c) => c.pattern).map((c) => c.use || "general"))].length,
      speedText,
      channel: config.SUPPORT_GROUP || "",
    });
    await message.sendReply(card);
  }
);

Module(
  {
    pattern: "games ?(.*)",
    desc: Lang.GAMES_DESC,
  },
  async (message, args) => {
    const gameCommands = commands.filter(
      (cmd) => cmd.use === "game" && cmd.pattern
    );
    if (!gameCommands.length) {
      return await message.sendReply(Lang.NO_GAMES);
    }
    const handlerPrefix = helpPrefix();
    let response = Lang.GAMES_HEADER;
    const rows = [];
    gameCommands.forEach((cmd) => {
      const name = commandName(cmd);
      if (name) {
        rows.push([handlerPrefix + name, cmd.desc || Lang.NA]);
        response += Lang.INFO_COMMAND.format(handlerPrefix + name);
        response += Lang.INFO_DESCRIPTION.format(cmd.desc || Lang.NA);
        if (cmd.use) response += Lang.INFO_TYPE.format(category(cmd.use));
        if (cmd.usage) response += Lang.INFO_USAGE.format(formatUsage(name, cmd.usage));
        if (cmd.warn) response += Lang.INFO_WARNING.format(cmd.warn);
        response += "\n";
      }
    });
    await message.sendTable({
      title: Lang.GAMES_HEADER.trim(),
      headers: [Lang.TABLE_COMMAND, Lang.TABLE_DESCRIPTION],
      rows,
      text: response,
    });
    await sendQuickReplies(message, Lang.GAMES_PICK || "اختار لعبة:", [
      ["🎯 كويز", `${helpPrefix()}quiz`],
      ["📋 القائمة", `${helpPrefix()}menu`],
    ]);
  }
);

Module(
  {
    pattern: "setinfo ?(.*)",
    fromMe: true,
    desc: Lang.SETINFO_DESC,
    use: "settings",
  },
  async (message, match) => {
    const infoText = Lang.SETINFO.replaceAll("{p}", helpPrefix());

    return await message.sendReply(infoText);
  }
);

Module(
  {
    pattern: "setname ?(.*)",
    fromMe: true,
    desc: Lang.SETNAME_DESC,
    use: "settings",
  },
  async (message, match) => {
    const name = match[1]?.trim();
    if (!name)
      return await message.sendReply(Lang.SETNAME_NEED.format(helpPrefix()));
    const parts = config.BOT_INFO.split(";");
    parts[0] = name;
    await setVar("BOT_INFO", parts.join(";"));
    return await message.sendReply(
      Lang.SETNAME_DONE.format(name)
    );
  }
);

Module(
  {
    pattern: "setowner ?(.*)",
    fromMe: true,
    desc: Lang.SETOWNER_DESC,
    use: "settings",
  },
  async (message, match) => {
    const owner = match[1]?.trim();
    if (!owner)
      return await message.sendReply(Lang.SETOWNER_NEED.format(helpPrefix()));
    const parts = config.BOT_INFO.split(";");
    parts[1] = owner;
    await setVar("BOT_INFO", parts.join(";"));
    return await message.sendReply(
      Lang.SETOWNER_DONE.format(owner)
    );
  }
);

Module(
  {
    pattern: "setimage",
    fromMe: true,
    desc: Lang.SETIMAGE_DESC,
    use: "settings",
  },
  async (message) => {
    const reply = message.reply_message;
    if (!reply?.image) return await message.sendReply(Lang.SETIMAGE_NEED.format(helpPrefix()));

    const file = await reply.download();
    try {
      if ((await fs.promises.stat(file)).size > MAX_MEDIA_BYTES) {
        return await message.sendReply(Lang.SETIMAGE_TOO_LARGE);
      }
      const ref = await saveMedia("bot-image", await fs.promises.readFile(file), reply.mimetype || "image/jpeg");
      const parts = config.BOT_INFO.split(";");
      parts[2] = ref;
      await setVar("BOT_INFO", parts.join(";"));
      return await message.sendReply(Lang.SETIMAGE_DONE);
    } finally {
      await fs.promises.unlink(file).catch((error) => console.error("Failed to delete bot image download:", error.message));
    }
  }
);
Module(
  {
    pattern: "testalive",
    fromMe: true,
    desc: Lang.TESTALIVE_DESC,
    usage: ".testalive",
    use: "utility",
  },
  async (message, match) => {
    const aliveMessage = config.ALIVE;

    if (!aliveMessage) {
      return await message.sendReply(
        Lang.TEST_DEFAULT
      );
    }

    await message.sendReply(Lang.TESTING);
    await parseAlive(message, aliveMessage);
  }
);

Module(
  {
    pattern: "mem",
    fromMe: true,
    desc: Lang.MEM_DESC,
    use: "system",
  },
  async (message) => {
    const mb = (n) => (n / 1024 / 1024).toFixed(1) + " MB";
    const m = process.memoryUsage();
    const { CustomAuthState } = require("../core/auth");
    const sessions = Object.entries(CustomAuthState.getStats())
      .map(([, s], i) => `  session ${i + 1}: ${s.keys} keys, ${s.pendingWrites} pending`)
      .join("\n");
    const handles =
      typeof process._getActiveHandles === "function"
        ? process._getActiveHandles().length
        : "n/a";
    await message.sendReply(
      "```" +
        `rss        : ${mb(m.rss)}\n` +
        `heap used  : ${mb(m.heapUsed)} / ${mb(m.heapTotal)}\n` +
        `external   : ${mb(m.external)}\n` +
        `buffers    : ${mb(m.arrayBuffers)}\n` +
        `uptime     : ${Math.round(process.uptime() / 60)} min\n` +
        `handles    : ${handles}\n` +
        `sessions   :\n${sessions || "  none"}` +
        "```",
    );
  },
);
