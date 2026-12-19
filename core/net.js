// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

async function getBuffer(url, timeoutMs = 30000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// a promise that cannot hang: it either settles or is abandoned
function withTimeout(promise, ms, label = "operation") {
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    timer.unref?.();
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

// Ten good pictures out of thirty links, with a deadline. Doing this one link at a
// time is what made the image commands look dead: a slow host held the reply for
// its full timeout, thirty times over. Parallel workers stop at the deadline and
// return whatever they have.
async function collectImages(
  urls,
  count,
  { deadlineMs = 25000, perImageMs = 8000, concurrency = 5, validate = () => true } = {},
) {
  const out = [];
  const list = Array.isArray(urls) ? urls.filter(Boolean) : [];
  const deadline = Date.now() + deadlineMs;
  let cursor = 0;
  const worker = async () => {
    while (out.length < count && Date.now() < deadline && cursor < list.length) {
      const url = list[cursor++];
      try {
        const buffer = await getBuffer(url, perImageMs);
        if (buffer && buffer.length > 3 && validate(buffer)) out.push({ url, buffer });
      } catch (_) {
        // a dead link is not an error: try the next one
      }
    }
  };
  const workers = Math.max(1, Math.min(concurrency, list.length || 1));
  await Promise.all(Array.from({ length: workers }, worker));
  return out.slice(0, count);
}

module.exports = { getBuffer, withTimeout, collectImages };
