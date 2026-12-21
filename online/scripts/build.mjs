import fs from "node:fs";
const read = (f) => fs.readFileSync("worker/" + f, "utf8");
const code = read("index.js")
  .replace('"__PAGE__"', () => JSON.stringify(read("index.html")))
  .replace('"__SCRIPT__"', () => JSON.stringify(read("app.js")))
  .replace('"__STYLE__"', () => JSON.stringify(read("app.css")));
fs.mkdirSync("dist/server", { recursive: true });
fs.mkdirSync("dist/.openai", { recursive: true });
fs.writeFileSync("dist/server/index.js", code);
fs.copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
