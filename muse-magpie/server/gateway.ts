import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export async function localGatewaySettings(env: Readonly<Record<string, string>>): Promise<boolean> {
  const xdg = env.XDG_CONFIG_HOME;
  const configHome = xdg && isAbsolute(xdg)
    ? xdg
    : join(env.HOME || env.USERPROFILE || homedir(), ".config");
  try {
    const settings = JSON.parse(await readFile(join(configHome, "muse", "settings.json"), "utf8"));
    const route = settings?.endpoint_transport;
    if (settings?.schema_version !== 1 || route?.auth !== "none" || typeof route.base_url !== "string") {
      return false;
    }
    const url = new URL(route.base_url);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}
