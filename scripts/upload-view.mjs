// Run via a PTY and provide the project-specific credentials through hidden stdin.
import { createHash } from "node:crypto";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import readline from "node:readline";
if (!process.stdin.isTTY) throw Error("必须使用受保护的终端输入");
execFileSync("stty", ["-echo"], { stdio: ["inherit", "ignore", "ignore"] });
console.log("Ready for private upload");
const rl = readline.createInterface({ input: process.stdin, terminal: false });
const cfg = await new Promise((resolve) => rl.once("line", resolve));
rl.close();
execFileSync("stty", ["echo"], { stdio: ["inherit", "ignore", "ignore"] });
const { url, service, upload, mode } = JSON.parse(cfg);
const endpoint = new URL(url);
if (
  endpoint.protocol !== "https:" ||
  endpoint.username ||
  endpoint.password ||
  !service ||
  !upload
)
  throw Error("请核对站点");
const base = endpoint.origin;
const headers = { "OAI-Sites-Authorization": "Bearer " + service };
const dir = "private/online/";
async function post(key) {
  const data = fs.readFileSync(dir + key + ".json");
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(base + "/ingest/" + key, {
        method: "POST",
        redirect: "manual",
        headers: {
          ...headers,
          "x-atlas-upload": upload,
          "content-type": "application/json",
        },
        body: data,
        signal: AbortSignal.timeout(45000),
      });
      if (r.ok && (await r.json()).saved) return;
      console.log("status", r.status);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) {
      console.log("request", e.cause?.code || e.name);
    }
    await new Promise((r) => setTimeout(r, 900 * attempt));
  }
  throw Error("上传失败，未切换新清单");
}
const { cards } = JSON.parse(fs.readFileSync(dir + "board.json"));
const queue = cards.map((x) => x.key);
if (mode === "verify") {
  queue.push("board");
  let n = 0;
  while (queue.length) {
    const keys = queue.splice(0, 8);
    const r = await fetch(base + "/ingest/verify", {
      method: "POST",
      redirect: "error",
      headers: {
        ...headers,
        "x-atlas-upload": upload,
        "content-type": "application/json",
      },
      body: JSON.stringify(keys),
      signal: AbortSignal.timeout(40000),
    });
    if (!r.ok) throw Error("读取失败 " + r.status);
    const result = (await r.json()).results;
    for (const [i, k] of keys.entries()) {
      if (
        createHash("sha256")
          .update(fs.readFileSync(dir + k + ".json"))
          .digest("hex") !== result[i]
      )
        throw Error("校验失败");
      n++;
    }
  }
  console.log("verified cloud objects", n);
} else if (mode === "probe") {
  for (const authenticated of [false, true]) {
    const r = await fetch(base + "/", {
      headers: authenticated ? headers : {},
      redirect: "manual",
      signal: AbortSignal.timeout(18000),
    });
    console.log(
      authenticated ? "service" : "unauthenticated",
      r.status,
      (await r.text()).includes("Growth Atlas"),
    );
  }
  await post(queue[0]);
  console.log("first account saved");
} else {
  let saved = 0;
  async function run() {
    while (queue.length) {
      const key = queue.shift();
      await post(key);
      if (++saved % 10 === 0) console.log("saved", saved);
    }
  }
  await Promise.all([run(), run(), run(), run()]);
  await post("board");
  console.log("published", saved);
}
