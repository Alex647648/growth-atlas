import { spawn } from "node:child_process";
import { gzipSync, gunzipSync } from "node:zlib";
import { Workspace } from "../src/model.js";
function gh(args, input) {
  return new Promise((resolve, reject) => {
    const cmd = spawn("gh", ["api", "--hostname", "github.com", ...args], {
      timeout: 25000,
      env: { ...process.env, GH_PROMPT_DISABLED: "1" },
    });
    const chunks = [];
    cmd.stdout.on("data", (d) => chunks.push(d));
    cmd.stderr.resume();
    cmd.on("error", () => reject(Error("未找到 GitHub CLI")));
    cmd.on("close", (status) => {
      let obj;
      try {
        obj = JSON.parse(Buffer.concat(chunks).toString());
      } catch {}
      if (status !== 0 || !obj)
        return reject(Error("GitHub 请求失败，请检查网络、gh 登录与写入权限"));
      resolve(obj);
    });
    cmd.stdin.on("error", () => {});
    cmd.stdin.end(input ? JSON.stringify(input) : "");
  });
}
export class PrivateRepo {
  constructor(repository, call = gh) {
    if (
      !/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repository) ||
      repository.endsWith("/..")
    )
      throw Error("私有仓库配置有误");
    this.base = "repos/" + repository;
    this.call = call;
    this.path = this.base + "/contents/atlas.json.gz";
  }
  async verify() {
    const repo = await this.call([this.base]);
    if (
      !repo.private ||
      repo.visibility !== "private" ||
      !repo.permissions?.push ||
      "repos/" + repo.full_name !== this.base
    )
      throw Error("仓库非私有、身份变化或无权限，已停止同步");
  }
  async read(existing) {
    await this.verify();
    const files = await this.call([this.base + "/contents"]);
    this.managed = files.some((f) => f.name === ".atlas-state.json");
    const file = files.find((f) => f.name === "atlas.json.gz");
    if (!file) return { sha: null };
    if (file.sha === existing) return { sha: file.sha };
    const obj = await this.call([this.base + "/git/blobs/" + file.sha]);
    if (obj.encoding !== "base64" || obj.sha !== file.sha)
      throw Error("云端版本不匹配");
    const raw = gunzipSync(Buffer.from(obj.content, "base64"), {
      maxOutputLength: 14000000,
    });
    return { sha: file.sha, db: Workspace.parse(JSON.parse(raw)) };
  }
  async put(db, sha) {
    await this.verify();
    if (this.managed)
      throw Error("此私库由云端看板管理。本机修改已保留，请从研究台导入。");
    const workspace = Workspace.parse(db);
    if (workspace.mode !== "local") throw Error("请分开保存示例和私有研究数据");
    const data = Buffer.from(JSON.stringify(workspace));
    if (data.length > 13000000) throw Error("数据量超过同步上限，请导出备份");
    const result = await this.call(
      ["--method", "PUT", this.path, "--input", "-"],
      {
        message: "Archive workspace " + new Date().toISOString(),
        content: gzipSync(data).toString("base64"),
        ...(sha ? { sha } : {}),
      },
    );
    if (!result.content?.sha) throw Error("未确认云端版本");
    return result.content.sha;
  }
}
