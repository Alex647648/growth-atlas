import { createServer } from "node:http";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { Store } from "./store.js";
import { collect, parseInput } from "./tiktok.js";
import { serveMedia } from "./media.js";
import { indexProfile, cacheView } from "./profile.js";
import { Capture } from "../src/model.js";
const root = fileURLToPath(new URL("../", import.meta.url));
export function buildServer(store, port, collector = collect) {
  const host = "127.0.0.1:" + port,
    secret = randomUUID();
  const html = fs
    .readFileSync(join(root, "docs/index.html"), "utf8")
    .replace(
      "<head>",
      '<head><meta name="atlas-service" content="' +
        secret +
        '">' +
        (store.site
          ? '<meta name="atlas-site" content="' + store.site + '">'
          : ""),
    );
  let task = null,
    scheduled;
  const schedule = () => {
    clearTimeout(scheduled);
    scheduled = setTimeout(() => store.sync(), 1350);
    scheduled.unref();
  };
  return createServer(async (req, res) => {
    const reply = (value, code = 200) => {
      res.writeHead(code, { "content-type": "application/json;charset=utf-8" });
      res.end(JSON.stringify(value));
    };
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-frame-options", "DENY");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return reply({}, 403);
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }
    if (req.method === "GET" && req.url === "/health")
      return reply({ service: "growth-atlas-v2" });
    if (req.url.startsWith("/media/"))
      return serveMedia({ store, req, res, reply, secret });
    if (req.headers["x-atlas"] !== secret) return reply({}, 403);
    try {
      if (req.method === "GET" && req.url === "/api/workspace")
        return reply({ ...store.status(), db: store.state.db });
      if (req.method === "GET" && req.url === "/api/status")
        return reply({ ...store.status(), task });
      if (
        req.method !== "POST" ||
        req.headers["content-type"] !== "application/json"
      )
        return reply({}, 405);
      let size = 0,
        chunks = [];
      for await (const c of req) {
        size += c.length;
        if (size > 13000000) return reply({}, 413);
        chunks.push(c);
      }
      const input = JSON.parse(Buffer.concat(chunks));
      if (req.url === "/api/sync") {
        if (input.pull) {
          store.check(input.rev);
          if (!store.conflict || store.running)
            throw Error("状态已更新，请重新检查");
        }
        await store.sync(input.pull === true);
        return reply(store.status());
      }
      if (req.url === "/api/save") {
        if (task?.state === "busy") throw Error("采集中，请稍后再编辑");
        store.replace(input.db, input.rev);
        schedule();
        return reply(store.status());
      }
      if (req.url === "/api/collect") {
        store.check(input.rev);
        if (task?.state === "busy") throw Error("已有任务正在采集");
        parseInput(input.link);
        task = { state: "busy", id: randomUUID(), message: "检查来源" };
        reply(task, 202);
        try {
          let profile;
          const result = await collector(
            input.link,
            (msg) => (task.message = msg),
            store.state.db.accounts,
            async (view) => {
              const current = store.state.db.accounts.find(
                (a) =>
                  a.platform.toLowerCase() === "tiktok" &&
                  a.handle.replace(/^@/, "").toLowerCase() === view.data.handle,
              );
              const expected =
                current?.scans?.[0]?.uid || current?.profile?.uid;
              if (expected && expected !== view.data.uid)
                throw Error("与上次档案账号编号不同");
              profile = indexProfile(store.dir, view).data;
              cacheView(store.dir, view).catch(() => {});
            },
          );
          if (result.profileOnly) {
            const id = store.saveProfile(profile, input.rev);
            task = {
              state: "done",
              id: task.id,
              account: id,
              message: "仅取得公开主页，未生成新作品分析，保留已有样本。",
            };
            schedule();
            return;
          }
          const cap = Capture.parse(result);
          task.message = "生成分析与时间快照";
          const id = store.archive(cap, input.rev, profile);
          task = {
            state: "done",
            id: task.id,
            account: id,
            message: "已归档 " + cap.samples.length + " 条公开选样",
          };
          schedule();
        } catch (err) {
          task = {
            state: "error",
            id: task.id,
            message: err.issues
              ? "采样结构不完整，已保留原档。"
              : err.message.slice(0, 180),
          };
        }
        return;
      }
      return reply({}, 404);
    } catch (err) {
      if (!res.headersSent)
        reply(
          {
            error: err.issues
              ? "格式或关联校验失败，请检查数据"
              : err.message.slice(0, 180),
          },
          409,
        );
    }
  });
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const store = new Store(join(root, "private")),
    port = 46197;
  const server = buildServer(store, port);
  server.listen(port, "127.0.0.1", () => {
    console.log("Growth Atlas · http://127.0.0.1:" + port + "/");
    store.sync();
  });
  setInterval(() => store.sync(), 120000).unref();
}
