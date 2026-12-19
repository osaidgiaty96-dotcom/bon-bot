// Quick-reply buttons: a tap sends the button id back as plain text, and the
// command router already treats that text as a command, so every id here is a
// real command the user could also type.
//
// WhatsApp shows at most three buttons under one message. When a channel link
// is configured it takes one of them. If the phone refuses the interactive
// message, the same actions go out as text lines so nothing is lost.

const config = require("../../config");
const ui = require("../../core/ui");

const CHANNEL_LABEL = "قناة البوت";

function buildButtons(replies, { channel = true } = {}) {
  const wanted = replies
    .filter(([label, id]) => label && id)
    .map(([text, id]) => ({ text: ui.clip(text, ui.LIMITS.buttonText), id }));
  const room = channel && config.SUPPORT_GROUP ? 2 : 3;
  const buttons = wanted.slice(0, room);
  if (channel && config.SUPPORT_GROUP) {
    buttons.push({ text: CHANNEL_LABEL, url: config.SUPPORT_GROUP });
  }
  return buttons;
}

async function sendQuickReplies(message, text, replies, { footer = "" } = {}) {
  const buttons = buildButtons(replies);
  if (ui.enabled() && buttons.length) {
    try {
      return await message.sendButtons({ text, footer, buttons });
    } catch (error) {
      console.error("[quick] buttons failed, sending text instead:", error.message);
    }
  }
  const lines = replies
    .filter(([label, id]) => label && id)
    .map(([label, id]) => `• ${id} — ${label}`)
    .join("\n");
  return message.client.sendMessage(message.jid, { text: lines ? `${text}\n\n${lines}` : text });
}

module.exports = { sendQuickReplies, buildButtons };
