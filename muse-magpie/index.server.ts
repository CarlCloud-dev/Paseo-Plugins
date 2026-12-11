import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createMuseProvider } from "./server/provider.js";

import { Usage } from "./server/usage.js";

export default function contribute(
  server: Pick<PluginServerContext, "registerProvider">,
) {
  const usage = new Usage();
  server.registerProvider(createMuseProvider(usage));
  return () => {};
}
