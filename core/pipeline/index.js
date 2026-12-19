// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

function compose(stack) {
  return (env, last) => {
    let called = -1;
    const run = (i) => {
      if (i <= called) return Promise.reject(new Error("next() called more than once"));
      called = i;
      const fn = i === stack.length ? last : stack[i];
      if (!fn) return Promise.resolve();
      try {
        return Promise.resolve(fn(env, () => run(i + 1)));
      } catch (error) {
        return Promise.reject(error);
      }
    };
    return run(0);
  };
}

const { normalize } = require("./normalize");
const { dispatch } = require("./dispatcher");

const middleware = [
  require("./middleware/blocklist"),
  require("./middleware/receipts"),
  require("./middleware/store"),
  require("./middleware/antibot"),
  require("./middleware/antispam"),
  require("./middleware/pm-guard"),
  require("./middleware/text"),
  require("./middleware/sticker-cmd"),
  require("./middleware/debug-log"),
  require("./middleware/filters"),
];
const chain = compose(middleware);

async function handle(raw, sock) {
  const env = normalize(raw, sock);
  if (!env) return;
  try {
    await chain(env, dispatch);
  } catch (error) {
    // a suspended Postgres connection must not cost the user their message:
    // reset the pool and run the same message through once more
    const { withDbRetry, isConnectionError } = require("../db");
    if (!isConnectionError(error)) throw error;
    console.error("[pipeline] database connection lost, retrying the message once");
    await withDbRetry(async () => {
      await chain(env, dispatch);
    });
  }
}

module.exports = { compose, handle, middleware };
