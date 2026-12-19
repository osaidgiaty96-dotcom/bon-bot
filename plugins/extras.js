// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

// A small set of everyday commands for the owner and his groups:
// reminders, prayer times, weather, and a Python quiz. Nothing here needs an API
// key, and every reply is in Arabic.

const axios = require("axios");
const { Module } = require("../main");
const { scheduledMessages } = require("./utils/db/schedulers");

const P = () => (require("../config").HANDLERS || ".").split("")[0];

// "10m", "2h", "1d", "1h30m"
function parseDelay(text) {
  const value = String(text || "").trim().toLowerCase();
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  const compound = value.match(/^(\d+)([smhd])(\d+)([smhd])$/);
  if (compound) {
    return Number(compound[1]) * unit[compound[2]] + Number(compound[3]) * unit[compound[4]];
  }
  const single = value.match(/^(\d+)([smhd])$/);
  if (single) return Number(single[1]) * unit[single[2]];
  return null;
}

function humanDelay(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `${hours} ساعة و${rest} دقيقة` : `${hours} ساعة`;
  const days = Math.floor(hours / 24);
  return `${days} يوم`;
}

// .remind 10m اتصل بأمك
Module(
  {
    pattern: "remind ?(.*)",
    desc: "تذكير بعد مدة: .remind 10m نص",
    use: "utility",
  },
  async (message, match) => {
    const raw = String(match[1] || "").trim();
    if (!raw || raw === "list") {
      return await message.sendReply(
        `*⏰ التذكير*\n\nاكتب: \`${P()}remind 10m اتصل بأمك\`\nالمدد: 30m دقيقة، 2h ساعتان، 1d يوم.\n\n_يُرسل التذكير في هذه المحادثة، ويبقى محفوظًا حتى لو أعيد تشغيل البوت._`
      );
    }
    const parts = raw.split(/\s+/);
    const ms = parseDelay(parts[0]);
    const text = parts.slice(1).join(" ").trim();
    if (!ms) {
      return await message.sendReply(`_الصيغة: \`${P()}remind 10m نص التذكير\`_`);
    }
    if (!text) {
      return await message.sendReply("_اكتب نص التذكير بعد المدة. مثال: 10m اتصل بأمك_");
    }
    if (ms < 60000) return await message.sendReply("_أقل مدة دقيقة واحدة._");
    if (ms > 30 * 86400000) return await message.sendReply("_أقصى مدة 30 يومًا._");
    try {
      await scheduledMessages.add(message.jid, `⏰ *تذكير*\n${text}`, new Date(Date.now() + ms));
      return await message.sendReply(`✅ _تم. سأذكّرك بعد ${humanDelay(ms)}._`);
    } catch (error) {
      console.error("[remind] failed:", error.message);
      return await message.sendReply("_تعذّر حفظ التذكير. حاول مرة أخرى._");
    }
  }
);

// .prayer [city]
Module(
  {
    pattern: "prayer ?(.*)",
    desc: "مواقيت الصلاة لمدينة: .prayer الدار البيضاء",
    use: "utility",
  },
  async (message, match) => {
    const city = String(match[1] || "").trim() || "Casablanca";
    try {
      const { data } = await axios.get("https://api.aladhan.com/v1/timingsByCity", {
        params: { city, country: "", method: 3 },
        timeout: 15000,
      });
      const timings = data?.data?.timings;
      const place = data?.data?.meta?.timezone || city;
      if (!timings) throw new Error("no timings");
      const order = [
        ["Fajr", "الفجر"],
        ["Dhuhr", "الظهر"],
        ["Asr", "العصر"],
        ["Maghrib", "المغرب"],
        ["Isha", "العشاء"],
      ];
      const lines = order.map(([key, label]) => `• ${label}: *${String(timings[key]).slice(0, 5)}*`);
      const date = data?.data?.date?.readable || "";
      return await message.sendReply(
        `🕌 *مواقيت الصلاة — ${city}*\n_${date}_\n\n${lines.join("\n")}\n\n_(${place})_`
      );
    } catch (error) {
      console.error("[prayer] failed:", error.message);
      return await message.sendReply("_تعذّر جلب المواقيت الآن. تحقق من اسم المدينة وحاول مرة أخرى._");
    }
  }
);

// .weather [city]
Module(
  {
    pattern: "weather ?(.*)",
    desc: "حالة الطقس لمدينة: .weather الدار البيضاء",
    use: "utility",
  },
  async (message, match) => {
    const city = String(match[1] || "").trim() || "Casablanca";
    try {
      const geo = await axios.get("https://geocoding-api.open-meteo.com/v1/search", {
        params: { name: city, count: 1, language: "ar" },
        timeout: 15000,
      });
      const place = geo.data?.results?.[0];
      if (!place) return await message.sendReply(`_لم أجد مدينة باسم_ *${city}*`);
      const forecast = await axios.get("https://api.open-meteo.com/v1/forecast", {
        params: {
          latitude: place.latitude,
          longitude: place.longitude,
          current: "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
          daily: "temperature_2m_max,temperature_2m_min",
          timezone: "auto",
          forecast_days: 1,
        },
        timeout: 15000,
      });
      const now = forecast.data?.current || {};
      const daily = forecast.data?.daily || {};
      const code = Number(now.weather_code);
      const sky =
        code === 0 ? "صافٍ ☀️" :
        code <= 3 ? "غيوم متفرقة ⛅" :
        code <= 48 ? "ضباب 🌫️" :
        code <= 67 ? "مطر 🌧️" :
        code <= 77 ? "ثلج 🌨️" :
        code <= 82 ? "زخات مطر 🌦️" :
        "عاصفة ⛈️";
      return await message.sendReply(
        `🌤️ *الطقس في ${place.name}*\n\n• الحالة: *${sky}*\n• الحرارة الآن: *${Math.round(now.temperature_2m)}°*\n• اليوم: ${Math.round(daily.temperature_2m_min?.[0])}° إلى ${Math.round(daily.temperature_2m_max?.[0])}°\n• الرطوبة: ${now.relative_humidity_2m}%\n• الريح: ${Math.round(now.wind_speed_10m)} كم/س`
      );
    } catch (error) {
      console.error("[weather] failed:", error.message);
      return await message.sendReply("_تعذّر جلب الطقس الآن. حاول مرة أخرى._");
    }
  }
);

// .quiz — أسئلة بايثون
const PY_QUIZ = [
  { q: "ما ناتج: len([1, 2, 3])؟", a: ["3", "2", "1", "خطأ"], right: 0 },
  { q: "أي كلمة تُستخدم لتعريف دالة في بايثون؟", a: ["func", "def", "function", "define"], right: 1 },
  { q: "ما نوع القيمة: 3.14؟", a: ["int", "str", "float", "bool"], right: 2 },
  { q: "كيف نضيف عنصرًا إلى قائمة L؟", a: ["L.add(x)", "L.push(x)", "L.append(x)", "L.insert(x)"], right: 2 },
  { q: "ما ناتج: 7 // 2؟", a: ["3.5", "3", "4", "1"], right: 1 },
  { q: "أي عبارة تفتح ملفًا للقراءة؟", a: ['open("f.txt")', 'read("f.txt")', 'file("f.txt")', 'load("f.txt")'], right: 0 },
  { q: "ما ناتج: \"a\" + \"b\"؟", a: ["ab", "a b", "خطأ", "ba"], right: 0 },
  { q: "كيف نكتب تعليقًا في بايثون؟", a: ["//", "#", "/* */", "--"], right: 1 },
  { q: "ما ناتج: bool(0)؟", a: ["True", "False", "0", "خطأ"], right: 1 },
  { q: "أي نوع لتخزين مفتاح وقيمة؟", a: ["list", "tuple", "dict", "set"], right: 2 },
];

Module(
  {
    pattern: "quiz",
    desc: "سؤال برمجة بايثون مع أربعة اختيارات",
    use: "utility",
  },
  async (message) => {
    const item = PY_QUIZ[Math.floor(Math.random() * PY_QUIZ.length)];
    const options = item.a.map((choice, index) => `*${index + 1}.* ${choice}`).join("\n");
    return await message.sendReply(
      `🧠 *سؤال بايثون*\n\n${item.q}\n\n${options}\n\n_أرسل رقم الجواب._\n||الجواب الصحيح: ${item.right + 1}||`
    );
  }
);

console.log("[extras] reminders, prayer times, weather and quiz are ready");
