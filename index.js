// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

const path = require("path");
const fs = require("fs");
if (fs.existsSync("./config.env")) {
  require("dotenv").config({ path: "./config.env" });
}

require("./core/logbuffer").install();

const { logger } = require("./config");
const { boot } = require("./core/app");

// keep-warm: the free-tier Postgres suspends its compute after a few idle
// minutes, and the first command after that pays a multi-second wake-up.
// A trivial query every few minutes keeps it running.
if (process.env.DATABASE_URL) {
  const { sequelize } = require("./core/db");
  const timer = setInterval(() => {
    sequelize.query("SELECT 1").catch(() => {});
  }, 4 * 60 * 1000);
  if (timer.unref) timer.unref();
}

if (require.main === module) {
  boot().catch((error) => {
    console.error(`Fatal error in main execution: ${error.message}`, error);
    logger.fatal({ err: error }, `Fatal error in main execution`);
    process.exit(1);
  });
}
