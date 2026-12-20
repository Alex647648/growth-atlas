import fs from "node:fs";
import { Workspace } from "../src/model.js";
const read = (f) => fs.readFileSync(f, "utf8");
const html = read("dist/index.html")
  .replace(/<script type="module"[^>]*src="([^"]+)"><\/script>/, (_, p) => "")
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)".*?>/,
    (_, p) => "<style>" + read("dist/" + p) + "</style>",
  );
const js = fs.readdirSync("dist/assets").find((n) => n.endsWith(".js"));
const single = html.replace(
  "</body>",
  () =>
    '<script type="module">' +
    read("dist/assets/" + js).replace(/<\/script/gi, "<\\/script") +
    "</script></body>",
);
if (process.argv[2]) {
  const data = Workspace.parse(JSON.parse(read(process.argv[2])));
  fs.mkdirSync("private", { recursive: true });
  fs.writeFileSync(
    "private/Atlas.html",
    single.replace(
      'id="initial">null',
      () => 'id="initial">' + JSON.stringify(data).replaceAll("<", "\\u003c"),
    ),
  );
} else {
  fs.writeFileSync("docs/index.html", single);
  fs.writeFileSync("docs/.nojekyll", "");
}
