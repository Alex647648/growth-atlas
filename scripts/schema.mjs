import { z } from "zod";
import { Workspace } from "../src/model.js";
import fs from "node:fs";
fs.writeFileSync(
  "workspace.schema.json",
  JSON.stringify(z.toJSONSchema(Workspace, { io: "input" }), null, 2) + "\n",
);
