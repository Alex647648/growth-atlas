// Run after npm run build. Use a separate Sites checkout with its hosting manifest.
import fs from "node:fs";
import path from "node:path";
import { build } from "vite";
const root = path.resolve(process.argv[2] || "");
if (
  !fs.existsSync(path.join(root, ".openai/hosting.json")) ||
  root === process.cwd()
)
  throw Error("请指定独立 Sites 源码目录");
const admin = fs.readFileSync("dist/index.html", "utf8");
if (!admin.includes('id="initial">null</script>'))
  throw Error("禁止内置工作区");
const getAsset = (regex) =>
  fs.readFileSync(path.join("dist", admin.match(regex)[1]), "utf8");
const js = getAsset(/src="([^"]+\.js)"/),
  css = getAsset(/href="([^"]+\.css)"/);
const html = admin
  .replace(/src="[^"]+\.js"/, 'src="/studio.js"')
  .replace(/href="[^"]+\.css"/, 'href="/studio.css"')
  .replace("<head>", '<head><meta name="atlas-service" content="sites">');
const bundle = await build({
  configFile: false,
  logLevel: "warn",
  build: {
    write: false,
    target: "es2022",
    lib: {
      entry: "online/worker/contract.js",
      formats: ["iife"],
      name: "AtlasBundle",
    },
    minify: "oxc",
  },
});
const code = bundle[0].output.find((x) => x.type === "chunk").code;
if (!code.includes("AtlasBundle")) throw Error("Invalid worker bundle");
for (const file of [
  "worker",
  "scripts",
  "tests",
  "README.md",
  "package.json",
  ".gitignore",
])
  fs.cpSync("online/" + file, path.join(root, file), { recursive: true });
const write = (file, text) =>
  fs.writeFileSync(path.join(root, "worker", file), text);
write("contract.js", code + "\nexport const shared=AtlasBundle.shared;\n");
write("studio.html", html);
write("studio.js", js);
write("studio.css", css);
console.log("Staged owner workspace", js.length, css.length, code.length);
