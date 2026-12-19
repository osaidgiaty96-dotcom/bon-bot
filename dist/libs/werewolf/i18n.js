const M = {
    en: {
        onlyGroup: "❌ This command can only be used in a group!",
        invalidTarget: "❌ Invalid target. Use the player's list index (e.g. *1*), phone number (e.g. *6281xxxxxxxx*), or @mention.",
        noActiveGame: "❌ No active game.",
        noLobby: "❌ No active lobby.",
        notHost: "❌ Only the host or owner can do that!",
        deadCannotAct: "❌ Dead players cannot use this action.",
        wrongPhaseNight: "❌ This action can only be used during the night phase!",
        wrongPhaseDay: "❌ Voting can only be done during the day phase!",
        unknownSub: (sub) => `❌ Unknown subcommand: *${sub}*\nType */ww help* for help.`,
        langVoteOk: (name, lang, en, id) => `🌐 ${name} voted for *${lang.toUpperCase()}*. [EN: ${en} | ID: ${id}]`,
        langInvalid: "❌ Invalid language. Use: */ww lang en* or */ww lang id*",
        langFinal: (lang) => `🌐 Game language set to: *${lang.toUpperCase()}*`,
        langNotInLobby: "❌ Language vote only available during lobby!",
        gameCreated: (host) => `🐺 *Werewolf game created by ${host}!*\n\n` +
            `📋 */ww join* — join\n` +
            `🌐 */ww lang en/id* — vote for language\n` +
            `👀 */ww players* — see player list\n` +
            `🎮 */ww begin* — host starts game (min. 4 players)\n\n` +
            `Waiting for players...`,
        gameAlreadyActive: "❌ There is already an active Werewolf game in this group!",
        alreadyInOtherGame: "❌ You are already active in another game!",
        joinOk: (name) => `✅ ${name} joined the Werewolf game!`,
        joinNoGame: "❌ No active lobby. Type */ww start* to create one!",
        joinAlreadyJoined: "ℹ️ You are already in the lobby!",
        joinStarted: "❌ Game has already started, cannot join!",
        joinOtherGame: "❌ You are already active in another game!",
        leaveOk: (name) => `👋 ${name} left the lobby.`,
        leaveStarted: "❌ Cannot leave after the game has started!",
        leaveNotIn: "ℹ️ You are not in this lobby.",
        playersHeader: (count) => `👥 *Werewolf Players (${count}):*`,
        beginAlreadyStarted: "❌ Game has already started!",
        beginNotHost: "❌ Only the host or owner can start the game!",
        beginMinPlayers: (current) => `❌ Need at least 4 players! Current: ${current}`,
        gameStarting: (count) => `🎮 *WEREWOLF GAME STARTS!*\n\n👥 *Players (${count}):*\n`,
        rolesDelivered: "📨 Your role card has been sent to each player's DM!",
        roleCardCaption: (emoji, title, team, desc, groupId) => `🎭 *Your Role: ${emoji} ${title}*\n🏳️ Team: ${team}\n\n📖 ${desc}\n\nGame running in: ${groupId}`,
        teamVillage: "🟢 Village",
        teamWerewolf: "🔴 Werewolf",
        wolfTeammates: (names) => `🐺 *Your wolf teammates:*\n${names}`,
        minionWolves: (names) => `😈 *The wolves you serve:*\n${names}`,
        nightStart: (round, count, list) => `🌙 *Night ${round} begins...*\n\nThe village sleeps. Night players act in silence.\n\n*Alive (${count}):*\n${list}\n\n⏰ Night lasts 90 seconds.`,
        wolfInstruction: (teammates, list) => `🐺${teammates}\nType */ww kill [number]* to choose a kill target:\n${list}`,
        wolfTeammatesInline: (names) => ` Your wolf teammates: ${names}\n`,
        seerInstruction: (list) => `🔮 Type */ww check [number]* to investigate someone:\n${list}`,
        doctorInstruction: (selfNote, list) => `🩺 Type */ww save [number]* to protect someone${selfNote}:\n${list}`,
        doctorSelfNote: " (including yourself)",
        witchInstruction: (potions, list) => `🧪 Your remaining potions:\n${potions}\n\nYou may skip.\n\n${list}`,
        witchHealPotion: "💊 Heal: */ww heal [number]*",
        witchPoisonPotion: "☠️ Poison: */ww poison [number]*",
        bodyguardInstruction: (list) => `🛡️ Type */ww protect [number]* to shield someone (1× only, not yourself):\n${list}`,
        wolfVote: (target, submitted, total) => `✅ Your vote: ${target} [${submitted}/${total} wolves]`,
        wolfVoteSingle: (target) => `✅ Night target locked: ${target}`,
        wolfConsensus: (target) => `🤝 Consensus reached! Night target: ${target}`,
        wolfSelf: "❌ Cannot kill a fellow wolf!",
        seerAlreadyDone: "ℹ️ You already investigated someone tonight.",
        seerSelf: "❌ Cannot investigate yourself!",
        seerResultWolf: (name) => `🔮 *Investigation Result:*\n${name} is...\n\n🔴 *A WEREWOLF!* They are dangerous!`,
        seerResultSafe: (name) => `🔮 *Investigation Result:*\n${name} is...\n\n🟢 *A Villager.* They are safe.`,
        doctorAlreadySaved: "ℹ️ You already chose a protection target tonight.",
        doctorSamePerson: "❌ Cannot protect the same person two nights in a row!",
        doctorSaved: (name) => `💊 You will protect ${name} tonight.`,
        witchHealUsed: "❌ Your healing potion is depleted!",
        witchHealOk: (name) => `💊 You healed ${name} with your potion!`,
        witchPoisonUsed: "❌ Your poison potion is depleted!",
        witchPoisonOk: (name) => `☠️ You poisoned ${name}!`,
        bodyguardUsed: "❌ Your shield has already been used!",
        bodyguardSelf: "❌ Cannot protect yourself!",
        bodyguardOk: (name) => `🛡️ You will protect ${name} tonight. If they are attacked, you die instead!`,
        dawnSafe: "☀️ *Dawn breaks!*\n\nNo one died last night. The village is safe!\n",
        dawnProtected: "☀️ *Dawn breaks!*\n\nThere was an attack last night, but it was repelled!\n",
        dawnBodyguardTrade: (name, emoji, title) => `☀️ *Dawn breaks!*\n\n🛡️ *${name}* (Bodyguard) died protecting someone!\nTheir role: ${emoji} *${title}*\n`,
        dawnKilled: (name, emoji, title) => `☀️ *Dawn breaks!*\n\n💀 *${name}* was found dead last night.\nTheir role: ${emoji} *${title}*\n`,
        cursedTurned: (name) => `🌑 *${name}* was attacked... and transformed into a Werewolf! 💀`,
        hunterPrompt: (name, list) => `🏹 ${name} You are dying! But you can shoot one last person.\nType */ww shoot [number]* within 60 seconds.\n\n${list}`,
        hunterShot: (hunter, target, emoji, title) => `🏹 *${hunter} shoots ${target} before dying!*\nTheir role: ${emoji} ${title}`,
        dayStart: (round, count, list) => `☀️ *Day Phase — Round ${round}*\n\nDiscuss who the werewolf is!\n\n*Alive (${count}):*\n${list}\n\nType */ww vote [number]* to vote for execution.\n⏰ Voting closes in 120 seconds.`,
        voteOk: (voter, target, mayorNote, submitted, total) => `🗳️ ${voter} voted for ${target}${mayorNote}. [${submitted}/${total}]`,
        mayorNote: " (×2 Mayor vote)",
        voteSelf: "❌ Cannot vote for yourself!",
        voteDeadPlayer: "❌ Dead players cannot vote.",
        voteResultHeader: "🗳️ *Vote Results:*\n",
        noVotes: "🗳️ No one voted! No execution today.\n\nNight falls...",
        voteTie: "⚖️ Tied vote! No execution.",
        eliminated: (name, emoji, title) => `☠️ *${name}* is executed by the village.\nTheir role: ${emoji} *${title}*`,
        kidEliminated: (name) => `☠️ *${name}* is executed by the village.\nTheir role: 👶 *Kid*\n\n😱 *THE VILLAGE KILLED THE KID!*\n🐺 *WEREWOLVES WIN!*`,
        winVillage: "🏆 *VILLAGE WINS!* All werewolves have been eliminated!",
        winWolf: "🐺 *WEREWOLVES WIN!* They have dominated the village!",
        roleRevealHeader: "\n\n*All Roles:*\n",
        thankYou: "\n\nThank you for playing! 🎉",
        statusHeader: (phase, round) => `📊 *Werewolf Game Status*\nPhase: ${phase} | Round: ${round}\n\n`,
        statusAlive: (count) => `*Alive (${count}):*\n`,
        statusDead: (count) => `\n*Dead (${count}):*\n`,
        statusNone: "None.",
        phaseNames: { lobby: "🏠 Lobby", night: "🌙 Night", day: "☀️ Day", ended: "🏁 Ended" },
        gameEndedBy: (name) => `🏁 Werewolf game ended by ${name}.`,
        helpText: `🐺 *WEREWOLF GAME*\n\n` +
            `*📋 Lobby:*\n` +
            `• */ww start* — Create lobby in group\n` +
            `• */ww join* — Join lobby\n` +
            `• */ww leave* — Leave lobby\n` +
            `• */ww lang en/id* — Vote for game language\n` +
            `• */ww players* — See player list\n` +
            `• */ww begin* — Host starts game (min. 4 players)\n\n` +
            `*🌙 Night Actions (group or DM):*\n` +
            `• */ww kill [no]* — 🐺 Werewolf: kill target\n` +
            `• */ww check [no]* — 🔮 Seer: investigate target\n` +
            `• */ww save [no]* — 🩺 Doctor: protect target\n` +
            `• */ww heal [no]* — 🧪 Witch: healing potion\n` +
            `• */ww poison [no]* — 🧪 Witch: poison potion\n` +
            `• */ww protect [no]* — 🛡️ Bodyguard: shield target\n` +
            `• */ww shoot [no]* — 🏹 Hunter: shoot when dying\n\n` +
            `*☀️ Day:*\n` +
            `• */ww vote [no]* — Vote for execution\n\n` +
            `*🔧 Other:*\n` +
            `• */ww status* — Game status\n` +
            `• */ww end* — Force end game (host/owner)\n` +
            `• */ww help* — Show this help\n\n` +
            `*🎭 Roles:* Villager, Werewolf, Alpha Werewolf, Seer, Doctor, Witch, Hunter, Bodyguard, Mayor, Minion, Cursed, Kid`,
    },
    id: {
        onlyGroup: "❌ Perintah ini hanya bisa digunakan di grup!",
        invalidTarget: "❌ Target tidak valid. Gunakan nomor urut pemain (mis. *1*), nomor HP (mis. *6281xxxxxxxx*), atau @mention.",
        noActiveGame: "❌ Tidak ada game aktif.",
        noLobby: "❌ Tidak ada lobby aktif.",
        notHost: "❌ Hanya host atau owner yang bisa melakukan ini!",
        deadCannotAct: "❌ Pemain yang sudah mati tidak bisa beraksi.",
        wrongPhaseNight: "❌ Aksi ini hanya bisa dilakukan saat fase malam!",
        wrongPhaseDay: "❌ Voting hanya bisa dilakukan saat fase siang!",
        unknownSub: (sub) => `❌ Subcommand tidak dikenal: *${sub}*\nKetik */ww help* untuk bantuan.`,
        langVoteOk: (name, lang, en, id) => `🌐 ${name} memilih bahasa *${lang.toUpperCase()}*. [EN: ${en} | ID: ${id}]`,
        langInvalid: "❌ Bahasa tidak valid. Gunakan: */ww lang en* atau */ww lang id*",
        langFinal: (lang) => `🌐 Bahasa game ditetapkan: *${lang.toUpperCase()}*`,
        langNotInLobby: "❌ Vote bahasa hanya tersedia saat lobby!",
        gameCreated: (host) => `🐺 *Game Werewolf dibuat oleh ${host}!*\n\n` +
            `📋 */ww join* — bergabung\n` +
            `🌐 */ww lang en/id* — vote bahasa game\n` +
            `👀 */ww players* — lihat daftar pemain\n` +
            `🎮 */ww begin* — host mulai game (min. 4 pemain)\n\n` +
            `Menunggu pemain bergabung...`,
        gameAlreadyActive: "❌ Sudah ada game Werewolf aktif di grup ini!",
        alreadyInOtherGame: "❌ Kamu sedang aktif di game lain!",
        joinOk: (name) => `✅ ${name} bergabung ke game Werewolf!`,
        joinNoGame: "❌ Tidak ada lobby aktif. Ketik */ww start* untuk membuat!",
        joinAlreadyJoined: "ℹ️ Kamu sudah bergabung di lobby ini!",
        joinStarted: "❌ Game sudah dimulai, tidak bisa bergabung!",
        joinOtherGame: "❌ Kamu sedang aktif di game lain!",
        leaveOk: (name) => `👋 ${name} meninggalkan lobby.`,
        leaveStarted: "❌ Tidak bisa keluar setelah game dimulai!",
        leaveNotIn: "ℹ️ Kamu tidak ada di lobby ini.",
        playersHeader: (count) => `👥 *Pemain Werewolf (${count}):*`,
        beginAlreadyStarted: "❌ Game sudah dimulai!",
        beginNotHost: "❌ Hanya host atau owner yang bisa memulai game!",
        beginMinPlayers: (current) => `❌ Butuh minimal 4 pemain! Saat ini: ${current}`,
        gameStarting: (count) => `🎮 *GAME WEREWOLF DIMULAI!*\n\n👥 *Pemain (${count}):*\n`,
        rolesDelivered: "📨 Kartu peran sudah dikirim ke DM masing-masing pemain!",
        roleCardCaption: (emoji, title, team, desc, groupId) => `🎭 *Peranmu: ${emoji} ${title}*\n🏳️ Tim: ${team}\n\n📖 ${desc}\n\nGame berjalan di: ${groupId}`,
        teamVillage: "🟢 Desa",
        teamWerewolf: "🔴 Serigala",
        wolfTeammates: (names) => `🐺 *Teman serigalamu:*\n${names}`,
        minionWolves: (names) => `😈 *Para serigala yang kamu dukung:*\n${names}`,
        nightStart: (round, count, list) => `🌙 *Malam ${round} dimulai...*\n\nDesa tertidur. Para pemain malam beraksi dalam sunyi.\n\n*Hidup (${count}):*\n${list}\n\n⏰ Malam berlangsung 90 detik.`,
        wolfInstruction: (teammates, list) => `🐺${teammates}\nKetik */ww kill [nomor]* untuk memilih target:\n${list}`,
        wolfTeammatesInline: (names) => ` Teman serigalamu: ${names}\n`,
        seerInstruction: (list) => `🔮 Ketik */ww check [nomor]* untuk mengecek seseorang:\n${list}`,
        doctorInstruction: (selfNote, list) => `🩺 Ketik */ww save [nomor]* untuk menyelamatkan seseorang${selfNote}:\n${list}`,
        doctorSelfNote: " (termasuk diri sendiri)",
        witchInstruction: (potions, list) => `🧪 Ramuan yang tersisa:\n${potions}\n\nKamu bisa skip.\n\n${list}`,
        witchHealPotion: "💊 Sembuhkan: */ww heal [nomor]*",
        witchPoisonPotion: "☠️ Racuni: */ww poison [nomor]*",
        bodyguardInstruction: (list) => `🛡️ Ketik */ww protect [nomor]* untuk melindungi seseorang (hanya 1×, tidak bisa diri sendiri):\n${list}`,
        wolfVote: (target, submitted, total) => `✅ Vote kamu: ${target} [${submitted}/${total} serigala]`,
        wolfVoteSingle: (target) => `✅ Target malam dikunci: ${target}`,
        wolfConsensus: (target) => `🤝 Konsensus! Target malam: ${target}`,
        wolfSelf: "❌ Tidak bisa membunuh sesama serigala!",
        seerAlreadyDone: "ℹ️ Kamu sudah melakukan pengecekan malam ini.",
        seerSelf: "❌ Tidak bisa mengecek diri sendiri!",
        seerResultWolf: (name) => `🔮 *Hasil Pengecekan:*\n${name} adalah...\n\n🔴 *SERIGALA!* Dia berbahaya!`,
        seerResultSafe: (name) => `🔮 *Hasil Pengecekan:*\n${name} adalah...\n\n🟢 *Warga Desa.* Dia aman.`,
        doctorAlreadySaved: "ℹ️ Kamu sudah memilih target penyelamatan malam ini.",
        doctorSamePerson: "❌ Tidak bisa menyelamatkan orang yang sama 2 malam berturut-turut!",
        doctorSaved: (name) => `💊 Kamu akan menyelamatkan ${name} malam ini.`,
        witchHealUsed: "❌ Ramuan penyembuhmu sudah habis!",
        witchHealOk: (name) => `💊 Kamu menyembuhkan ${name} dengan ramuan penyembuh!`,
        witchPoisonUsed: "❌ Ramuan racunmu sudah habis!",
        witchPoisonOk: (name) => `☠️ Kamu meracuni ${name}!`,
        bodyguardUsed: "❌ Perisaimu sudah terpakai!",
        bodyguardSelf: "❌ Tidak bisa melindungi diri sendiri!",
        bodyguardOk: (name) => `🛡️ Kamu melindungi ${name} malam ini. Jika mereka diserang, kamu yang mati!`,
        dawnSafe: "☀️ *Fajar tiba!*\n\nTidak ada yang mati semalam. Desa aman!\n",
        dawnProtected: "☀️ *Fajar tiba!*\n\nAda serangan malam ini, tapi berhasil digagalkan!\n",
        dawnBodyguardTrade: (name, emoji, title) => `☀️ *Fajar tiba!*\n\n🛡️ *${name}* (Pengawal) mati melindungi temannya!\nPerannya: ${emoji} *${title}*\n`,
        dawnKilled: (name, emoji, title) => `☀️ *Fajar tiba!*\n\n💀 *${name}* ditemukan tewas semalam.\nPerannya: ${emoji} *${title}*\n`,
        cursedTurned: (name) => `🌑 *${name}* diserang... dan berubah menjadi Serigala! 💀`,
        hunterPrompt: (name, list) => `🏹 ${name} Kamu mati! Tapi kamu bisa menembak satu orang terakhir.\nKetik */ww shoot [nomor]* dalam 60 detik.\n\n${list}`,
        hunterShot: (hunter, target, emoji, title) => `🏹 *${hunter} menembak ${target} sebelum pergi!*\nPerannya: ${emoji} ${title}`,
        dayStart: (round, count, list) => `☀️ *Fase Siang — Ronde ${round}*\n\nDiskusikan siapa serigala di antara kalian!\n\n*Hidup (${count}):*\n${list}\n\nKetik */ww vote [nomor]* untuk memilih yang dieksekusi.\n⏰ Voting ditutup dalam 120 detik.`,
        voteOk: (voter, target, mayorNote, submitted, total) => `🗳️ ${voter} memilih ${target}${mayorNote}. [${submitted}/${total}]`,
        mayorNote: " (×2 suara Walikota)",
        voteSelf: "❌ Tidak bisa memilih diri sendiri!",
        voteDeadPlayer: "❌ Pemain yang mati tidak bisa voting.",
        voteResultHeader: "🗳️ *Hasil Voting:*\n",
        noVotes: "🗳️ Tidak ada yang voting! Tidak ada eksekusi hari ini.\n\nMalam menjelang...",
        voteTie: "⚖️ Hasil voting seri! Tidak ada eksekusi.",
        eliminated: (name, emoji, title) => `☠️ *${name}* dihukum mati oleh desa.\nPerannya: ${emoji} *${title}*`,
        kidEliminated: (name) => `☠️ *${name}* dihukum mati oleh desa.\nPerannya: 👶 *Anak Kecil*\n\n😱 *TIDAK! Desa membunuh Anak Kecil!*\n🐺 *SERIGALA MENANG!*`,
        winVillage: "🏆 *DESA MENANG!* Semua serigala telah dieliminasi!",
        winWolf: "🐺 *SERIGALA MENANG!* Mereka telah menguasai desa!",
        roleRevealHeader: "\n\n*Semua Peran:*\n",
        thankYou: "\n\nTerima kasih sudah bermain! 🎉",
        statusHeader: (phase, round) => `📊 *Status Game Werewolf*\nFase: ${phase} | Ronde: ${round}\n\n`,
        statusAlive: (count) => `*Hidup (${count}):*\n`,
        statusDead: (count) => `\n*Mati (${count}):*\n`,
        statusNone: "Tidak ada.",
        phaseNames: { lobby: "🏠 Lobby", night: "🌙 Malam", day: "☀️ Siang", ended: "🏁 Selesai" },
        gameEndedBy: (name) => `🏁 Game Werewolf diakhiri oleh ${name}.`,
        helpText: `🐺 *GAME WEREWOLF*\n\n` +
            `*📋 Lobby:*\n` +
            `• */ww start* — Buat lobby di grup\n` +
            `• */ww join* — Bergabung ke lobby\n` +
            `• */ww leave* — Keluar dari lobby\n` +
            `• */ww lang en/id* — Vote bahasa game\n` +
            `• */ww players* — Lihat daftar pemain\n` +
            `• */ww begin* — Host mulai game (min. 4 pemain)\n\n` +
            `*🌙 Aksi Malam (grup atau DM):*\n` +
            `• */ww kill [no]* — 🐺 Serigala: bunuh target\n` +
            `• */ww check [no]* — 🔮 Peramal: cek target\n` +
            `• */ww save [no]* — 🩺 Dokter: selamatkan target\n` +
            `• */ww heal [no]* — 🧪 Penyihir: ramuan sembuh\n` +
            `• */ww poison [no]* — 🧪 Penyihir: ramuan racun\n` +
            `• */ww protect [no]* — 🛡️ Pengawal: lindungi target\n` +
            `• */ww shoot [no]* — 🏹 Pemburu: tembak saat mati\n\n` +
            `*☀️ Siang:*\n` +
            `• */ww vote [no]* — Voting siapa yang dieksekusi\n\n` +
            `*🔧 Lain-lain:*\n` +
            `• */ww status* — Lihat status game\n` +
            `• */ww end* — Paksa akhiri game (host/owner)\n` +
            `• */ww help* — Tampilkan bantuan ini\n\n` +
            `*🎭 Peran:* Warga, Serigala, Alpha Serigala, Peramal, Dokter, Penyihir, Pemburu, Pengawal, Walikota, Antek, Terkutuk, Anak Kecil`,
    },
};
export function messages(lang) {
    return M[lang];
}
