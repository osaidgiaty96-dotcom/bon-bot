import fs from "fs";
import type { ConfigCommands } from "../../types/structure/commands";
import { commands } from "../../libs";
import { TemplateBuilder } from "../../libs/interactive/TemplateBuilder";
import { BOT, CATEGORY_ORDER, CATEGORY_LABEL } from "../../core/branding";

/** Commands grouped by category, in a fixed order so nothing shuffles between restarts. */
export function groupedCommands(): Map<string, ConfigCommands[]> {
    const byCat = new Map<string, ConfigCommands[]>();
    for (const cmd of Array.from(commands.values())) {
        const cat = cmd.category || "misc";
        if (!byCat.has(cat)) byCat.set(cat, []);
        byCat.get(cat)!.push(cmd);
    }
    for (const list of byCat.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    const ordered = new Map<string, ConfigCommands[]>();
    for (const cat of CATEGORY_ORDER) if (byCat.has(cat)) ordered.set(cat, byCat.get(cat)!);
    for (const [cat, list] of byCat) if (!ordered.has(cat)) ordered.set(cat, list);
    return ordered;
}

export default {
    name: "menu",
    alias: ["allmenu", "commands", "command", "cmd", "القائمة"],
    category: "general",
    description: "قائمة الأوامر",
    async run({ Chisato, from, message, prefix, isOwner }: any) {
        const grouped = groupedCommands();
        const total = Array.from(grouped.values()).reduce((n, l) => n + l.length, 0);

        const text =
            `*${BOT.name}*\n` +
            `_الإصدار ${BOT.version} · الوضع: عام_\n\n` +
            `• المالك: ${BOT.owner}\n` +
            `• البادئة: ${prefix}\n` +
            `• الأوامر: ${total}\n` +
            `• الأقسام: ${grouped.size}\n\n` +
            `اضغط «فتح الأقسام» لتصفّح الأوامر، أو اكتب ${prefix}section <القسم>.`;

        const sections = [
            {
                title: "الأقسام",
                rows: Array.from(grouped.entries()).slice(0, 10).map(([cat, list]) => ({
                    title: CATEGORY_LABEL[cat] || cat,
                    description: `${list.length} أمر`,
                    id: `${prefix}section ${cat}`,
                })),
            },
        ];

        try {
            const builder = new TemplateBuilder.Native(Chisato);
            let media: Buffer | undefined;
            try {
                media = fs.readFileSync(BOT.menuImage);
            } catch {
                media = undefined;
            }
            builder.mainHeader(BOT.name, media);
            builder.mainBody(text).mainFooter(`📢 ${BOT.channel}`);
            builder.buttons(
                builder.button.list({ display: "≡ فتح الأقسام", sections }),
                builder.button.url({ display: "📢 القناة", url: BOT.channel })
            );
            const msg = await builder.render();
            await Chisato.relayMessage(from, msg.message, { messageId: msg.key.id });
            return;
        } catch (error: any) {
            Chisato.logger.error("menu", `interactive menu failed: ${error?.message || error}`);
        }

        // fallback: plain card, no buttons
        const lines = Array.from(grouped.entries())
            .map(([cat, list]) => `• ${CATEGORY_LABEL[cat] || cat}: ${prefix}section ${cat} (${list.length})`)
            .join("\n");
        await Chisato.sendText(from, `${text}\n\n${lines}\n\n📢 ${BOT.channel}`, message);
    },
};
