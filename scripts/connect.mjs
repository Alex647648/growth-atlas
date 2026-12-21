import fs from "node:fs";
import { PrivateRepo } from "../server/cloud.js";
import { Store, atomic } from "../server/store.js";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const repository = process.argv[2];
if (!repository)
  throw Error("用法 npm run connect -- OWNER/PRIVATE_REPOSITORY");
const api = new PrivateRepo(repository);
const file = "private/settings.json";
if (
  fs.existsSync(file) &&
  JSON.parse(fs.readFileSync(file)).repository !== repository
)
  throw Error("该目录已绑定另一个仓库，请在全新目录操作");
await api.verify();
fs.mkdirSync("private", { recursive: true, mode: 0o700 });
atomic(file, JSON.stringify({ repository }));
const store = new Store("private", api);
await store.sync();
console.log(store.message, "· 账号数", store.state.db.accounts.length);
if (store.conflict || !store.state.syncedAt) process.exitCode = 1;
