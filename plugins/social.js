// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const { Module } = require("../main");
const {
  pinterestSearch,
  downloadGram,
  pinterestDl,
  tiktok,
  igStalk,
  fb,
  gis,
  getBuffer,
} = require("./utils");
const { withTimeout, collectImages } = require("../core/net");
const axios = require("axios");
const { getString } = require("./utils/lang");
const Lang = getString("social");
const config = require("../config");
const { helpPrefix } = require("../core/plugins/registry");

const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com", "instagr.am"]);

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch (_) {
    return "";
  }
}

// share links redirect to the post; only Instagram's own hosts are followed, at every hop
async function checkRedirect(url) {
  if (!INSTAGRAM_HOSTS.has(hostOf(url)) || !url.split("/").includes("share")) return url;
  try {
    const res = await axios.get(url, {
      timeout: 10000,
      maxContentLength: 2 * 1024 * 1024,
      beforeRedirect: (options) => {
        if (!INSTAGRAM_HOSTS.has(String(options.hostname).toLowerCase())) {
          throw new Error("redirect left Instagram");
        }
      },
    });
    return res.request.res.responseUrl || url;
  } catch (_) {
    return url;
  }
}
Module(
  {
    pattern: "insta(?!ll) ?(.*)",
    desc: Lang.INSTA_DESC,
    usage: Lang.INSTA_USAGE,
    use: "download",
  },
  async (message, match) => {
    let mediaLinks = match[1] || message.reply_message?.text;
    if (!mediaLinks)
      return await message.sendReply(Lang.NEED_INSTA);

    const allUrls = mediaLinks.match(/\bhttps?:\/\/\S+/gi) || [];
    if (!allUrls.length)
      return await message.sendReply(Lang.NEED_INSTA);

    const instagramUrls = [];
    const instagramRegex =
      /(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:p|s|reel|tv)\/[\w-]+/i;

    for (let url of allUrls) {
      if (url.includes("gist") || url.includes("youtu")) continue;

      url = await checkRedirect(url);

      if (url.includes("stories")) continue;

      if (!INSTAGRAM_HOSTS.has(hostOf(url))) continue;

      if (instagramRegex.test(url)) {
        const mediaId = url.match(/\/([\w-]+)\/?$/)?.[1];
        if (mediaId && mediaId.length > 20) continue;

        instagramUrls.push(url);
      }
    }

    if (!instagramUrls.length)
      return await message.sendReply(Lang.NEED_VALID_INSTA);

    try {
      const allMediaUrls = [];
      const quotedMessage = message.reply_message
        ? message.quoted
        : message.data;

      for (const url of instagramUrls) {
        try {
          const downloadResult = await downloadGram(url);
          if (downloadResult && downloadResult.length) {
            allMediaUrls.push(...downloadResult);
          }
        } catch (err) {
          console.error("Error downloading from:", url, err?.message);
        }
      }

      if (!allMediaUrls.length)
        return await message.sendReply(
          Lang.WRONG
        );

      if (allMediaUrls.length === 1) {
        return await message.sendMessage(
          { url: allMediaUrls[0] },
          /\.(jpg|jpeg|png|webp|heic)(\?|$)/i.test(allMediaUrls[0])
            ? "image"
            : "video",
          {
            quoted: quotedMessage,
          }
        );
      }

      const albumObject = allMediaUrls.map((mediaUrl) => {
        return /\.(jpg|jpeg|png|webp|heic)(\?|$)/i.test(mediaUrl)
          ? { image: mediaUrl }
          : { video: mediaUrl };
      });
      albumObject[0].caption = Lang.DONE_ITEMS.format(allMediaUrls.length);
      return await message.client.albumMessage(
        message.jid,
        albumObject,
        message.data
      );
    } catch (err) {
      console.error("Insta command error:", err?.message || err);
      return await message.sendReply(
        Lang.WRONG
      );
    }
  }
);

Module(
  {
    pattern: "fb ?(.*)",
    desc: Lang.FB_DESC,
    usage: Lang.FB_USAGE,
    use: "download",
  },
  async (message, match) => {
    let videoLink = match[1] || message.reply_message?.message;

    if (/\bhttps?:\/\/\S+/gi.test(videoLink)) {
      videoLink = videoLink.match(/\bhttps?:\/\/\S+/gi)[0];
    }
    if (!videoLink) return await message.sendReply(Lang.NEED_FB);
    try {
      const { url } = await fb(videoLink);
      return await message.sendReply({ url }, "video");
    } catch (e) {
      console.error("Facebook download error:", e.message);
      return await message.sendReply(
        Lang.WRONG
      );
    }
  }
);

Module(
  {
    pattern: "ig ?(.*)",
    desc: Lang.IG_DESC,
    usage: Lang.IG_USAGE,
    excludeFromCommands: true,
    use: "search",
  },
  async (message, match) => {
    if (!match[1]) return await message.sendReply(Lang.NEED_IG_USER);

    if (match[1].startsWith("https") && match[1].includes("instagram")) {
      const usernameRegex = /instagram\.com\/([^/?]+)/i;
      const usernameMatch = match[1].match(usernameRegex);
      match[1] = usernameMatch && usernameMatch[1];
    }

    try {
      var accountInfo = await igStalk(encodeURIComponent(match[1]));
    } catch {
      return await message.sendReply(Lang.SERVER_BUSY);
    }

    await message.sendMessage({ url: accountInfo.profile_pic }, "image", {
      caption: Lang.IG_INFO.format(
        accountInfo.full_name,
        accountInfo.followers,
        accountInfo.following,
        accountInfo.bio,
        accountInfo.is_private ? Lang.YES : Lang.NO,
        accountInfo.posts
      ),
      quoted: message.data,
    });
  }
);

Module(
  {
    pattern: "story ?(.*)",
    desc: Lang.STORY_DESC,
    usage: Lang.STORY_USAGE,
    use: "download",
  },
  async (message, match) => {
    let userIdentifier =
      match[1] !== "" ? match[1] : message.reply_message.text;

    if (
      userIdentifier &&
      (userIdentifier.includes("/reel/") ||
        userIdentifier.includes("/tv/") ||
        userIdentifier.includes("/p/"))
    )
      return;
    if (!userIdentifier)
      return await message.sendReply(Lang.NEED_STORY);

    userIdentifier = !/\bhttps?:\/\/\S+/gi.test(userIdentifier)
      ? `https://instagram.com/stories/${userIdentifier}/`
      : userIdentifier.match(/\bhttps?:\/\/\S+/gi)[0];

    try {
      var storyData = await downloadGram(userIdentifier);
    } catch {
      return await message.sendReply(Lang.SERVER_ERROR_SORRY);
    }
    if (!storyData || !storyData.length)
      return await message.sendReply(Lang.NOT_FOUND);
    if (storyData.length === 1)
      return await message.sendReply(
        { url: storyData[0] },
        /\.(jpg|jpeg|png|webp)(\?|$)/i.test(storyData[0]) ? "image" : "video"
      );
    userIdentifier = userIdentifier
      .replace("https://instagram.com/stories/", "")
      .split("/")[0];
    let albumObject = storyData.map((storyMediaUrl) => {
      return /\.(jpg|jpeg|png|webp)(\?|$)/i.test(storyMediaUrl)
        ? { image: storyMediaUrl }
        : { video: storyMediaUrl };
    });
    albumObject[0].caption = Lang.STORIES_FROM.format(userIdentifier);
    return await message.client.albumMessage(
      message.jid,
      albumObject,
      message.data
    );
  }
);

Module(
  {
    pattern: "pinterest ?(.*)",
    desc: Lang.PIN_DESC,
    usage: Lang.PIN_USAGE,
    use: "download",
  },
  async (message, match) => {
    let userQuery = match[1] !== "" ? match[1] : message.reply_message.text;
    if (!userQuery)
      return await message.sendReply(Lang.NEED_PIN);

    if (/\bhttps?:\/\/\S+/gi.test(userQuery)) {
      userQuery = userQuery.match(/\bhttps?:\/\/\S+/gi)[0];
      let pinterestResult;
      try {
        pinterestResult = await withTimeout(pinterestDl(userQuery), 20000, "[pinterest] download");
      } catch (err) {
        console.error("pinterestDl error:", err?.message || err);
        return await message.sendReply(Lang.SERVER_ERROR);
      }

      if (
        !pinterestResult ||
        !pinterestResult.status ||
        !pinterestResult.result
      )
        return await message.sendReply(
          Lang.PIN_NO_MEDIA
        );

      const url = pinterestResult.result;
      const quotedMessage = message.reply_message
        ? message.quoted
        : message.data;
      const type = /\.(jpg|jpeg|png|webp|heic)(\?|$)/i.test(url) ? "image" : "video";
      await message.sendMessage({ url }, type, { quoted: quotedMessage });
    } else {
      let desiredCount = Math.min(Math.max(parseInt(userQuery.split(",")[1]) || 5, 1), 10);
      let searchQuery = userQuery.split(",")[0] || userQuery;
      let searchResults;
      try {
        const res = await withTimeout(pinterestSearch(searchQuery, desiredCount), 20000, "[pinterest] search");
        if (!res || !res.status || !Array.isArray(res.result)) {
          return await message.sendReply(Lang.PIN_NO_RESULTS);
        }
        searchResults = res.result;
      } catch (err) {
        console.error("pinterestSearch error:", err?.message || err);
        return await message.sendReply(
          Lang.PIN_SEARCH_ERROR
        );
      }

      const toDownload = Math.min(desiredCount, searchResults.length);
      await message.sendReply(
        Lang.PIN_DOWNLOADING.format(toDownload, searchQuery)
      );

      const imagesToSend = searchResults
        .slice(0, toDownload)
        .map((url) => ({ image: url }));
      imagesToSend[0].caption = Lang.PIN_RESULTS.format(searchQuery);
      try {
        await message.client.albumMessage(
          message.jid,
          imagesToSend,
          message.data
        );
      } catch (error) {
        console.log(
          "Album send failed, falling back to individual sends:",
          error
        );
        for (const url of searchResults.slice(0, toDownload)) {
          try {
            await message.sendMessage({ url }, "image");
          } catch (error) {
            console.error(
              "Error downloading pinterest item:",
              error?.message || error
            );
          }
        }
      }
    }
  }
);

Module(
  {
    pattern: "tiktok ?(.*)",
    desc: Lang.TIKTOK_DESC,
    usage: Lang.TIKTOK_USAGE,
    use: "download",
  },
  async (message, match) => {
    let videoLink = match[1] !== "" ? match[1] : message.reply_message.text;
    if (!videoLink) return await message.sendReply(Lang.NEED_TIKTOK);
    videoLink = videoLink.match(/\bhttps?:\/\/\S+/gi)?.[0];
    if (!videoLink) return await message.sendReply(Lang.NEED_TIKTOK);
    let downloadResult;
    try {
      downloadResult = await tiktok(videoLink);
      await message.sendReply(downloadResult, "video");
    } catch (error) {
      return await message.sendReply(
        Lang.WRONG
      );
    }
  }
);

module.exports = { checkRedirect };

// .pin <description>: ten web images for the description, swiped as an album, then a
// numbered pick that sends the one he chose in full quality.
const isJpegOrPng = (buf) =>
  buf && buf.length > 3 && ["ffd8ff", "89504e"].includes(buf.subarray(0, 3).toString("hex"));
const PIN_PICKS = new Map();
const PIN_PICK_TTL = 15 * 60 * 1000;

Module(
  {
    pattern: "pin ?(.*)",
    desc: Lang.PIN10_DESC,
    usage: Lang.PIN10_USAGE,
    use: "search",
  },
  async (message, match) => {
    const asked = String(match[1] || message.reply_message?.text || "").trim();
    if (!asked) return await message.sendReply(Lang.PIN10_NEED);
    const query = asked.split(",")[0].trim();
    // every stage leaves a line, so a silence can be read from the log afterwards
    const pinStarted = Date.now();
    console.log(`[pin] start "${query}" in ${message.jid?.endsWith("@g.us") ? "group" : "dm"}`);

    await message.sendReply(Lang.PIN10_SEARCHING.format(query));
    // the search itself gets a ceiling: three image engines in a row can hold the
    // reply for a minute, which reads as a hang on his phone
    let found = [];
    let slow = false;
    try {
      found = await withTimeout(gis(query, 30), 20000, "[pin] search");
    } catch (error) {
      slow = /timed out/i.test(String(error.message));
      console.error("[pin] search failed:", error.message);
    }
    if (!Array.isArray(found) || !found.length) {
      // a timeout says so, instead of pretending the search found nothing
      if (slow) return await message.sendReply(Lang.PIN10_SLOW || Lang.PIN10_NONE.format(query));
      return await message.sendReply(Lang.PIN10_NONE.format(query));
    }

    // only keep what really is a picture, so nothing broken lands in the album.
    // Parallel, with a deadline: one slow host can no longer hold the whole reply.
    const picked = await collectImages(found, 10, {
      deadlineMs: 25000,
      perImageMs: 8000,
      concurrency: 5,
      validate: isJpegOrPng,
    });
    if (!picked.length) {
      return await message.sendReply(Lang.PIN10_NONE.format(query));
    }

    PIN_PICKS.set(message.jid, { query, urls: picked.map((p) => p.url), at: Date.now() });

    // what he asked for: a swipeable carousel, every card a picture with an
    // "اختار" button under it, and a tap sends that picture alone in full quality.
    // If the carousel is refused or cannot be built, the album goes instead, and
    // if the album fails too the pictures go one by one: he never gets nothing.
    // Every send step gets its own ceiling. A relay that never resolves is what
    // left him with the searching line and nothing after it: the carousel upload
    // was awaited with no timer, so the album fallback below it never ran.
    // Groups are the case that failed for him: a rich carousel and a media album
    // are both refused or silently dropped there while the same send works in a
    // DM. In a group the pictures go one at a time, each with its own ceiling.
    const inGroup = String(message.jid || "").endsWith("@g.us");
    let sentCarousel = false;
    let delivered = false;
    if (!inGroup && config.PIN_CAROUSEL !== false) {
      try {
        await withTimeout(
          message.sendCarousel({
            body: Lang.PIN10_CAROUSEL.format(picked.length, query),
            footer: config.SUPPORT_GROUP || "",
            cards: picked.map((p, index) => ({
              image: p.buffer,
              body: `${index + 1} / ${picked.length}`,
              buttonText: Lang.PIN10_CARD_BUTTON,
              id: `${helpPrefix()}pinpick ${index + 1}`,
            })),
          }),
          30000,
          "[pin] carousel",
        );
        sentCarousel = true;
        delivered = true;
      } catch (error) {
        console.error("[pin] carousel refused or too slow, sending the album:", error.message);
      }
    }
    if (!sentCarousel && inGroup) {
      console.log(`[pin] group send: ${picked.length} pictures one by one`);
      for (const p of picked) {
        try {
          await withTimeout(message.sendMessage({ image: p.buffer }, "image"), 20000, "[pin] group image");
          delivered = true;
        } catch (inner) {
          console.error("[pin] group image failed:", inner?.stack || inner?.message || inner);
        }
      }
    } else if (!sentCarousel) {
      try {
        await withTimeout(
          message.client.albumMessage(
            message.jid,
            picked.map((p, index) => ({
              image: p.buffer,
              ...(index === 0 ? { caption: Lang.PIN10_ALBUM.format(picked.length, query) } : {}),
            })),
            message.data,
          ),
          30000,
          "[pin] album",
        );
        delivered = true;
      } catch (error) {
        console.error("[pin] album failed, sending one by one:", error.message);
        for (const p of picked) {
          try {
            await withTimeout(message.sendMessage({ image: p.buffer }, "image"), 20000, "[pin] single image");
            delivered = true;
          } catch (inner) {
            console.error("[pin] single image failed:", inner.message);
          }
        }
      }
    }
    console.log(`[pin] done in ${Date.now() - pinStarted}ms, delivered=${delivered}, carousel=${sentCarousel}`);
    if (!sentCarousel) {
      // always a closing line, even when every send failed
      await message
        .sendReply(
          delivered ? Lang.PIN10_PICK.format(picked.length) : Lang.PIN10_SEND_FAILED || Lang.PIN10_PICK.format(picked.length),
        )
        .catch((error) => console.error("[pin] closing line failed:", error.message));
    }
  }
);

// a card button: sends the picture of that card alone, in full quality
Module(
  {
    pattern: "pinpick ?(.*)",
    excludeFromCommands: true,
  },
  async (message, match) => {
    const entry = PIN_PICKS.get(message.jid);
    if (!entry) return await message.sendReply(Lang.PIN10_PICK_EXPIRED);
    if (Date.now() - entry.at > PIN_PICK_TTL) {
      PIN_PICKS.delete(message.jid);
      return await message.sendReply(Lang.PIN10_PICK_EXPIRED);
    }
    const chosen = parseInt(String(match[1] || "").trim(), 10);
    if (!Number.isFinite(chosen) || chosen < 1 || chosen > entry.urls.length) return;
    PIN_PICKS.delete(message.jid);
    try {
      const buffer = await getBuffer(entry.urls[chosen - 1]);
      if (!isJpegOrPng(buffer)) throw new Error("not a jpeg/png");
      await message.sendMessage({ image: buffer }, "image");
    } catch (error) {
      console.error("[pin] chosen image failed:", error.message);
      await message.sendReply(Lang.PIN10_PICK_FAILED);
    }
  }
);

Module({ on: "text", followUp: true }, async (message) => {
  const numberMatch = message.text?.match(/^\d+$/);
  if (!numberMatch) return;
  const entry = PIN_PICKS.get(message.jid);
  if (!entry) return;
  if (Date.now() - entry.at > PIN_PICK_TTL) {
    PIN_PICKS.delete(message.jid);
    return;
  }
  const chosen = parseInt(numberMatch[0], 10);
  if (chosen < 1 || chosen > entry.urls.length) return;
  PIN_PICKS.delete(message.jid);
  try {
    const buffer = await getBuffer(entry.urls[chosen - 1]);
    if (!isJpegOrPng(buffer)) throw new Error("not a jpeg/png");
    await message.sendMessage({ image: buffer }, "image");
  } catch (error) {
    console.error("[pin] chosen image failed:", error.message);
    await message.sendReply(Lang.PIN10_PICK_FAILED);
  }
});
