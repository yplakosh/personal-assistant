import { Mastra } from "@mastra/core/mastra";
import { coach } from "./agents/coach";

export const mastra = new Mastra({
  agents: { coach },
});
