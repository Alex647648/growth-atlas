import fs from "node:fs";
import { Workspace } from "../src/model.js";
const file = process.argv[2];
if (file) {
  const d = Workspace.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  console.log(
    "Validated accounts:",
    d.accounts.length,
    "Samples:",
    d.accounts.flatMap((a) => a.posts).length,
  );
} else {
  const html = fs.readFileSync("docs/index.html", "utf8");
  if (
    !html.includes('id="initial">null</script>') ||
    /<script[^>]* src=|<link rel="stylesheet"/.test(html)
  )
    throw Error("Expected local assets and an empty public seed");
  console.log("Public bundle has no preloaded workspace");
}
