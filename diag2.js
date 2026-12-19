import net from "node:net";
import dns from "node:dns/promises";
const hosts = [
  ["ep-aged-leaf-bgc6pt3s-pooler.c-9.eu-central-1.aws.neon.tech", [5432, 443]],
  ["ep-aged-leaf-bgc6pt3s.c-9.eu-central-1.aws.neon.tech", [5432]],
];
for (const [host, ports] of hosts) {
  try {
    const a = await dns.lookup(host, { all: true });
    console.log("DNS", host, a.map((x) => x.address).join(","));
  } catch (e) {
    console.log("DNS-FAIL", host, e.code || e.message);
    continue;
  }
  for (const port of ports) {
    await new Promise((res) => {
      const s = net.connect({ host, port, timeout: 8000 });
      const done = (msg) => { console.log(msg); s.destroy(); res(); };
      s.on("connect", () => done(`TCP OK ${host}:${port}`));
      s.on("timeout", () => done(`TCP TIMEOUT ${host}:${port}`));
      s.on("error", (e) => done(`TCP ERR ${host}:${port} ${e.code || e.message}`));
    });
  }
}
console.log("DIAG DONE");
setInterval(() => {}, 60000);
