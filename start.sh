#!/bin/sh
# Supervisor for the free host: the panel does not restart a process that exits,
# so one crash leaves the bot dead. This loop brings it back, keeps the console
# live, and appends everything to bot.log so the next death leaves evidence.
cd /home/container || exit 1

if [ -d .git ]; then
  git pull --ff-only 2>&1 | tail -2
fi
if [ ! -d node_modules ]; then
  sh .wispbyte/deploy.sh || exit 1
fi

LOG=/home/container/bot.log
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 2000000 ]; then
  mv -f "$LOG" "$LOG.1"
fi

export BON_SUPERVISOR=1
n=0
while true; do
  n=$((n + 1))
  started=$(date +%s)
  echo "[supervisor] $(date -u +%Y-%m-%dT%H:%M:%SZ) start #$n" | tee -a "$LOG"
  { /usr/local/bin/node --max-old-space-size=384 index.js 2>&1; echo "__EXIT_CODE__$?"; } | tee -a "$LOG"
  ran=$(( $(date +%s) - started ))
  echo "[supervisor] $(date -u +%Y-%m-%dT%H:%M:%SZ) node exited after ${ran}s, restarting" | tee -a "$LOG"
  if [ "$ran" -lt 20 ]; then
    sleep 20
  else
    sleep 5
  fi
done
