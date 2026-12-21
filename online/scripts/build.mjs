import fs from "node:fs";
const read = (f) => fs.readFileSync("worker/" + f, "utf8");
const code = [
  "contract.js",
  "metrics.js",
  "analysis.js",
  "growth.js",
  "collect.js",
  "research.js",
  "jobs.js",
  "mcp.js",
  "index.js",
]
  .map((file) =>
    read(file)
      .replace(/^import\s+\{[^}]+\}\s+from\s+["'][^"']+["'];?/gm, "")
      .replace(/^export (?=(?:async )?function |const )/gm, ""),
  )
  .join("\n")
  .replace('"__STUDIO_HTML__"', () => JSON.stringify(read("studio.html")))
  .replace('"__STUDIO_JS__"', () => JSON.stringify(read("studio.js")))
  .replace('"__STUDIO_CSS__"', () => JSON.stringify(read("studio.css")))
  .replace('"__PAGE__"', () => JSON.stringify(read("index.html")))
  .replace('"__SCRIPT__"', () => JSON.stringify(read("app.js")))
  .replace('"__STYLE__"', () => JSON.stringify(read("app.css")));
fs.mkdirSync("dist/server", { recursive: true });
fs.mkdirSync("dist/.openai", { recursive: true });
fs.writeFileSync("dist/server/index.js", code);
fs.copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
