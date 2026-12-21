import fs from "node:fs";
import { join } from "node:path";
import { Account, Workspace, empty, uid } from "../src/model.js";
import { PrivateRepo } from "./cloud.js";
import { mergeCapture } from "../src/automatic.js";
import { report } from "../src/data.js";
export function atomic(path, content) {
  const tmp = path + "." + uid();
  fs.writeFileSync(tmp, content, { mode: 0o600 });
  fs.renameSync(tmp, path);
}
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
export class Store {
  constructor(dir, repo) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.path = join(dir, "workspace.json");
    const conf = join(dir, "settings.json");
    const site = fs.existsSync(conf) ? read(conf).site : "";
    if (/^https:\/\/[a-z0-9.-]+\.chatgpt\.site$/.test(site)) this.site = site;
    this.repo =
      repo ||
      (fs.existsSync(conf) ? new PrivateRepo(read(conf).repository) : null);
    const init = join(dir, "atlas.json");
    this.state = fs.existsSync(this.path)
      ? read(this.path)
      : {
          rev: uid(),
          sha: null,
          dirty: fs.existsSync(init),
          db: fs.existsSync(init) ? read(init) : empty(),
        };
    this.state.db = Workspace.parse(this.state.db);
    this.message = this.repo ? "等待私有仓库同步" : "本机存储";
    this.conflict = false;
    this.persist();
  }
  persist() {
    atomic(this.path, JSON.stringify(this.state));
  }
  status() {
    return {
      revision: this.state.rev,
      message: this.message,
      conflict: this.conflict,
      dirty: this.state.dirty,
      connected: !!this.repo,
      syncedAt: this.state.syncedAt || null,
    };
  }
  check(rev) {
    if (rev !== this.state.rev)
      throw Error("工作区已由其他窗口更新，请刷新后重试");
  }
  replace(db, rev) {
    this.check(rev);
    const next = Workspace.parse(db);
    if (next.mode !== "local") throw Error("私有工作区不接收模拟数据");
    let nextState = { ...this.state, rev: uid(), dirty: true, db: next };
    atomic(this.path, JSON.stringify(nextState));
    this.state = nextState;
    if (this.repo && !this.conflict) this.message = "已保存本机，等待上传";
  }
  saveProfile(profile, rev) {
    this.check(rev);
    const db = structuredClone(this.state.db);
    let a = db.accounts.find(
      (a) =>
        a.platform.toLowerCase() === "tiktok" &&
        a.handle.replace(/^@/, "").toLowerCase() === profile.handle,
    );
    if (!a) {
      if (
        db.accounts.some(
          (x) =>
            x.profile?.uid === profile.uid || x.scans[0]?.uid === profile.uid,
        )
      )
        throw Error("请先核对账号是否更名");
      a = Account.parse({
        id: "tk-" + profile.uid,
        name: profile.name,
        platform: "TikTok",
        handle: profile.handle,
        area: "待核",
        niche: "待分类",
        date: profile.stamp.slice(0, 10),
        url: "https://www.tiktok.com/@" + profile.handle,
        followers: profile.followers,
        zone: "UTC",
      });
      db.accounts.unshift(a);
    }
    if (a.profile && a.profile.uid !== profile.uid)
      throw Error("主页账号身份已变化");
    a.profile = { ...profile, archive: a.profile?.archive };
    this.replace(db, rev);
    return a.id;
  }
  archive(cap, rev, profile) {
    this.check(rev);
    const db = mergeCapture(this.state.db, cap);
    const a = db.accounts[0];
    if (profile) a.profile = { ...profile, archive: a.profile?.archive };
    const dir = join(this.dir, "archive", "tk-" + cap.uid);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const prefix = join(dir, cap.stamp.replace(/[:.]/g, "-"));
    atomic(prefix + ".json", JSON.stringify(cap, null, 2));
    atomic(prefix + ".md", report(db, a));
    this.replace(db, rev);
    return a.id;
  }
  async sync(forcePull = false) {
    if (!this.repo) return;
    if (this.running) return this.running;
    this.running = this.perform(forcePull)
      .catch((err) => {
        this.message = this.state.dirty
          ? "本机已保存，云端待重试"
          : "同步暂不可用";
        this.message += " · " + err.message.slice(0, 100);
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }
  async perform(forcePull) {
    this.message = "正在同步";
    const before = this.state.rev;
    const remote = await this.repo.read(this.state.sha);
    if (this.state.sha !== remote.sha) {
      if (!remote.db) throw Error("远端档案缺失，已暂停覆盖");
      if (this.state.dirty && (!forcePull || this.state.rev !== before)) {
        this.conflict = true;
        this.message = "两端有修改，已暂停覆盖";
        return;
      }
      if (this.state.dirty)
        atomic(
          join(this.dir, "conflict-" + uid() + ".json"),
          JSON.stringify(this.state.db),
        );
      this.state = { sha: remote.sha, rev: uid(), dirty: false, db: remote.db };
    }
    this.conflict = false;
    if (this.state.dirty) {
      const source = this.state;
      const sha = await this.repo.put(source.db, source.sha);
      this.state.sha = sha;
      this.state.dirty = source.rev !== this.state.rev;
    }
    this.state.syncedAt = new Date().toISOString();
    this.message = this.state.dirty ? "本机有新修改，等待上传" : "私有云已同步";
    this.persist();
  }
}
