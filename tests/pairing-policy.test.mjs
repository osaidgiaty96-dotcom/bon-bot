import assert from "node:assert/strict";
import { pairingPolicy } from "../dist/libs/client/pairing-policy.js";

const PHONE = "212649922494";

// A tiny mock of the pairing lifecycle: what the session creds and the marker
// look like after each step, driven only by the policy under test.
function runCycles(n) {
    const creds = {};            // stored session creds
    let marker = null;           // .pairing.json
    const log = { codeRequests: 0, clears: 0, codes: [] };

    for (let i = 1; i <= n; i++) {
        const p = pairingPolicy({ creds, marker, pairingNumber: PHONE, now: 1000 * i });
        if (p.action === "reuse-creds") { log.codes.push(p.code); continue; }
        if (p.action === "reuse-marker") { log.codes.push(p.code); continue; }
        if (p.action === "request-new") {
            if (p.clear) { log.clears++; delete creds.me; delete creds.pairingCode; }
            log.codeRequests++;
            const code = "AAAA" + i + "ZZZ";
            creds.pairingCode = code;
            creds.me = { id: PHONE + "@s.whatsapp.net" };
            marker = { phone: PHONE, at: 1000 * i, code };
            log.codes.push(code);
            continue;
        }
    }
    return { creds, log };
}

// 1. Three consecutive 515 reconnects keep ONE code, clear nothing, re-request nothing.
{
    const { log } = runCycles(3);
    assert.equal(log.codeRequests, 1, "code requested exactly once across 3 cycles");
    assert.equal(log.clears, 0, "session never cleared while a pairing code is pending");
    assert.equal(new Set(log.codes).size, 1, "same code reported on every cycle");
}

// 2. Registered session does nothing at all.
{
    const p = pairingPolicy({ creds: { registered: true, me: { id: "x@s.whatsapp.net" } }, pairingNumber: PHONE });
    assert.equal(p.action, "registered");
}

// 3. A stale unregistered session with no pending code is cleared once, then a code is requested.
{
    const p = pairingPolicy({ creds: { me: { id: "old@s.whatsapp.net" } }, marker: null, pairingNumber: PHONE });
    assert.equal(p.action, "request-new");
    assert.equal(p.clear, true);
}

// 4. A fresh marker alone (creds not yet written) is respected: no new request.
{
    const p = pairingPolicy({ creds: {}, marker: { at: Date.now(), code: "ZZZZZZZZ" }, pairingNumber: PHONE });
    assert.equal(p.action, "reuse-marker");
    assert.equal(p.code, "ZZZZZZZZ");
}

// 5. No pairing number and nothing pending: wait, never request.
{
    const p = pairingPolicy({ creds: {}, marker: null, pairingNumber: "" });
    assert.equal(p.action, "wait");
}

// 6a. A pending code in creds whose marker is stale is dead: clear it and request exactly one new code.
{
    const staleCreds = { pairingCode: "DEADCODE", me: { id: PHONE + "@s.whatsapp.net" } };
    const p = pairingPolicy({ creds: staleCreds, marker: { at: 1, code: "DEADCODE" }, pairingNumber: PHONE, now: Date.now() });
    assert.equal(p.action, "request-new");
    assert.equal(p.clear, true);
}

// 6. An expired marker with no creds pending and a pairing number: one clean request, nothing to clear.
{
    const p = pairingPolicy({ creds: {}, marker: { at: 1, code: "OLD" }, pairingNumber: PHONE, now: Date.now() });
    assert.equal(p.action, "request-new");
    assert.equal(p.clear, false);
}

console.log("pairing-policy: all checks passed");
