import { execFile } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { DEFAULT_ACCOUNT_ID } from "./accounts";

const execFileAsync = promisify(execFile);

export function isMagpieModel(id?: string | null): boolean {
  return id?.startsWith("magpie/") ?? false;
}

export function magpieCatalogStamp(accountId: string): string {
  if (accountId !== DEFAULT_ACCOUNT_ID) return "";
  try {
    return String(statSync(join(homedir(), ".gemini", "antigravity-cli", "magpie-settings.json")).mtimeMs);
  } catch {
    return "";
  }
}

export async function readMagpieLaunch(accountId: string, requestedModel?: string) {
  if (accountId !== DEFAULT_ACCOUNT_ID) return undefined;
  const local = join(
    process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"),
    "Programs", "magpie", "magpie.com",
  );
  const command = process.platform === "win32"
    ? (isAbsolute(local) && existsSync(local) ? local : "magpie.com")
    : "magpie";
  try {
    const { stdout } = await execFileAsync(command, ["agy", "env"], {
      timeout: 3000, maxBuffer: 64 * 1024, windowsHide: true,
    });
    const values = new Map<string, string>();
    for (const line of stdout.split(/\r?\n/)) {
      const split = line.indexOf("=");
      if (split > 0) values.set(line.slice(0, split), line.slice(split + 1));
    }
    const settings = values.get("settings");
    const model = values.get("model");
    const key = values.get("GEMINI_API_KEY");
    const url = values.get("GOOGLE_GEMINI_BASE_URL");
    if (!settings || !isAbsolute(settings) || !model || !isMagpieModel(model) || !key || !url) {
      return undefined;
    }
    if (requestedModel !== undefined) {
      const data = JSON.parse(await readFile(settings, "utf8"));
      const models = data?.customModelsConfig?.customModels;
      if (models === null || typeof models !== "object" || !Object.hasOwn(models, requestedModel)) {
        return undefined;
      }
    }
    return { settings, model, env: { GEMINI_API_KEY: key, GOOGLE_GEMINI_BASE_URL: url } };
  } catch {
    // Discovery is optional. Do not log the command output: it contains the gateway key.
    return undefined;
  }
}
