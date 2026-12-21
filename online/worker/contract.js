import { Workspace, questions } from "../../src/model.js";
import { mergeCapture } from "../../src/automatic.js";
import { z } from "zod";
z.config({ jitless: true });
export const shared = { Workspace, questions, mergeCapture };
