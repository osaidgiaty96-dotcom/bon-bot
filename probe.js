import net from "node:net";
import tls from "node:tls";
import dns from "node:dns/promises";
import https from "node:https";
const hosts = ["web.whatsapp.com","g.whatsapp.com","static.whatsapp.net"];
for (const h of hosts) {
  try { const a = await dns.lookup(h,{all:true}); console.log("DNS", h, a.map(x=>x.address).join(",")); }
  catch(e){ console.log("DNS-FAIL", h, e.code); continue; }
  await new Promise(res=>{ const s=net.connect({host:h,port:443,timeout:8000}); const done=m=>{console.log(m); s.destroy(); res();};
    s.on("connect",()=>done("TCP OK "+h+":443")); s.on("timeout",()=>done("TCP TIMEOUT "+h)); s.on("error",e=>done("TCP ERR "+h+" "+(e.code||e.message))); });
  await new Promise(res=>{ const s=tls.connect({host:h,port:443,servername:h,timeout:10000},()=>{console.log("TLS OK",h,s.getProtocol()); s.end(); res();});
    s.on("error",e=>{console.log("TLS ERR",h,e.code||e.message); res();}); s.on("timeout",()=>{console.log("TLS TIMEOUT",h); s.destroy(); res();}); });
}
await new Promise(res=>{ const req=https.get("https://web.whatsapp.com/",{timeout:12000},r=>{console.log("HTTPS",r.statusCode); r.resume(); res();}); req.on("error",e=>{console.log("HTTPS ERR",e.code||e.message); res();}); req.on("timeout",()=>{console.log("HTTPS TIMEOUT"); req.destroy(); res();}); });
console.log("PROBE DONE");
setInterval(()=>{},60000);
