import { createWelcomeImage } from "../../utils/converter/welcome.js";
import path from "path";
export default {
    name: "testwelcome",
    alias: ["testwel", "debugwelcome"],
    usage: "",
    category: "debugging",
    description: "Test welcome message with custom image (for debugging welcome/leave feature)",
    isOwner: true,
    async run({ Chisato, from, message }) {
        await Chisato.sendReaction(from, "⏳", message.key);
        try {
            const sender = message.sender;
            if (!sender) {
                return Chisato.sendText(from, "❌ Cannot get sender information", message);
            }
            let groupName = "Test Group";
            let memberCount = 1;
            if (from.includes("@g.us")) {
                const groupMetadata = await Chisato.groupMetadata(from);
                groupName = groupMetadata.subject;
                memberCount = groupMetadata.participants.length;
            }
            let profilePicUrl;
            try {
                profilePicUrl = await Chisato.profilePictureUrl(sender, "image");
            }
            catch {
                profilePicUrl = path.join(process.cwd(), "media", "noprofile.png");
            }
            const pushName = message.pushName || sender.split("@")[0];
            const welcomeBuffer = await createWelcomeImage(profilePicUrl, pushName, groupName, memberCount);
            await Chisato.sendImage(from, welcomeBuffer, `*WELCOME TEST* 🎉\n\n*User:* ${pushName}\n*Group:* ${groupName}\n*Members:* ${memberCount}\n\n_This is a test message for welcome/leave feature_`, message);
            await Chisato.sendReaction(from, "✅", message.key);
        }
        catch (error) {
            await Chisato.sendReaction(from, "❌", message.key);
            console.error("Welcome test error:", error);
            await Chisato.sendText(from, `❌ Failed to create welcome image.\n\nError: ${error.message}`, message);
        }
    },
};
