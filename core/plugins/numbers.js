// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

// A stable number per command, so a member can type .12 instead of a long name.
// The map is frozen in the database the first time it is built: a command keeps
// its number even after other commands are added or removed, because a number he
// shared with his members must never come to mean something else.

const KEY = "COMMAND_NUMBERS";

let byName = new Map();
let byNumber = new Map();
let loaded = false;
let loading = null;

function commandNames() {
  // required lazily: the registry loads the plugins, which load this module
  const { commands, commandName } = require("./registry");
  const typeable = commands.filter((c) => c.pattern && !c.on);
  return [...new Set(typeable.map(commandName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en"));
}

const model = () => {
  const { BotVariable } = require("../database");
  return BotVariable;
};

function applyMap(object) {
  byName = new Map();
  byNumber = new Map();
  for (const [name, number] of Object.entries(object || {})) {
    const n = Number(number);
    if (!name || !Number.isFinite(n) || n <= 0) continue;
    byName.set(name, n);
    byNumber.set(n, name);
  }
}

async function save() {
  const BotVariable = model();
  await BotVariable.upsert({ key: KEY, value: JSON.stringify(Object.fromEntries(byName)) });
}

// numbers a command that has none yet, after the highest number in use
async function sync() {
  const names = commandNames();
  let highest = 0;
  for (const n of byName.values()) if (n > highest) highest = n;
  let changed = false;
  for (const name of names) {
    if (byName.has(name)) continue;
    highest += 1;
    byName.set(name, highest);
    byNumber.set(highest, name);
    changed = true;
  }
  if (changed) await save();
  return changed;
}

async function load() {
  if (loading) return loading;
  loading = (async () => {
    try {
      const row = await model().findByPk(KEY, { raw: true });
      if (row?.value) applyMap(JSON.parse(row.value));
    } catch (error) {
      console.error("[numbers] could not read the command numbers:", error.message);
    }
    // nothing stored yet: the alphabetical order becomes the frozen order
    if (!byName.size) {
      let n = 0;
      for (const name of commandNames()) {
        n += 1;
        byName.set(name, n);
        byNumber.set(n, name);
      }
    }
    loaded = true;
    try {
      await sync();
    } catch (error) {
      console.error("[numbers] could not store the command numbers:", error.message);
    }
    return byName.size;
  })();
  return loading;
}

const numberOf = (name) => byName.get(String(name || "").toLowerCase()) || 0;
const nameForNumber = (n) => byNumber.get(Number(n)) || "";
const ready = () => loaded;

module.exports = { load, sync, numberOf, nameForNumber, ready, KEY };
