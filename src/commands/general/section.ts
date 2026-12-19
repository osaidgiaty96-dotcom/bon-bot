import type { ConfigCommands } from "../../types/structure/commands";
import { BOT, CATEGORY_LABEL, DESC_AR } from "../../core/branding";
import { groupedCommands } from "./menu";

/** Global, stable numbering: fixed category order, commands alphabetical inside a category. */
let cache: { ordered: ConfigCommands[]; index: Map<string, number> } | null = null;

function numbering() {
    if (cache) return cache;
    const grouped = groupedCommands();
    const ordered: ConfigCommands[] = [];
    for (const list of grouped.values()) ordered.push(...list);
    const index = new Map<string, number>();
    ordered.forEach((cmd, i) => index.set(cmd.name, i + 1));
    cache = { ordered, index };
    return cache;
}

export default {
    name: "section",
    alias: ["sections", "قسم", "الاقسام"],
    usage: "<القسم>",
    category: "general",
    description: "قسم من القائمة",
    async run({ Chisato, from, message, prefix, query }: any) {
        const grouped = groupedCommands();
        const wanted = String(query || "").trim().toLowerCase();

        if (!wanted) {
            const lines = Array.from(grouped.entries())
                .map(([cat, list]) => `• *${CATEGORY_LABEL[cat] || cat}* — ${prefix}section ${cat} (${list.length})`)
                .join("\n");
            return Chisato.sendText(
                from,
                `*${BOT.name}*\n\n${lines}\n\n_اكتب_ ${prefix}section <القسم> _لعرض أوامره._\n📢 ${BOT.channel}`,
                message
            );
        }

        const key = Array.from(grouped.keys()).find(
            (cat) => cat === wanted || (CATEGORY_LABEL[cat] || "").includes(wanted)
        );
        if (!key) {
            return Chisato.sendText(
                from,
                `⚠️ لا يوجد قسم بهذا الاسم. الأقسام: ${Array.from(grouped.keys()).join(", ")}`,
                message
            );
        }

        const { index } = numbering();
        const list = grouped.get(key)!;
        const body = list
            .map((cmd) => `*${index.get(cmd.name)}.* ${prefix}${cmd.name} — ${DESC_AR[cmd.name] || cmd.description || ""}`)
            .join("\n");

        const text =
            `*「 ${CATEGORY_LABEL[key] || key} 」*\n` +
            `_${list.length} أمر_\n\n` +
            `${body}\n\n` +
            `_استعمل_ ${prefix}menu _للعودة إلى القائمة._\n📢 ${BOT.channel}`;

        await Chisato.sendText(from, text, message);
    },
};
