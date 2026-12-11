import { spawn } from "node:child_process";
import { mkdtemp, readFile, rmdir } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, isAbsolute, join, normalize } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { terminateProcess, type PluginServerContext, type UsageReport } from "@getpaseo/plugin/server";
import { hashAccountKey, toneFromUsedPct, unavailable, windowFromUsedPct } from "@getpaseo/plugin/server/usage";
import { z } from "zod";

const PROVIDER = "claudette-win";
const PASEO_WAIT_MS = 16_500;
const QUERY_TIMEOUT_MS = 38_000;
const DEFERRED_RESULT_MS = 60_000;
const MAX_STALE_SAMPLE_MS = 5 * 60_000;
const EXIT_GRACE_MS = 1_250;
const WORKSPACE_REMOVE_ATTEMPTS = 8;
const WORKSPACE_REMOVE_RETRY_MS = 250;
const CLAUDE_USAGE_ARGS = [
  "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
  "--no-session-persistence", "--strict-mcp-config", "--setting-sources=", "--tools=",
  "--permission-mode", "plan",
];
const ROUTING_ENV = ["host", "remote_claude", "ssh", "forward_env", "forward_claude_env"].map(
  (key) => `CLAUDETTE_${key.toUpperCase()}`,
);
const executablePath = z.string().refine((path) =>
  isAbsolute(path) && basename(path).toLowerCase() === "claudette.exe"
);
const inputSchema = z.object({ executable: executablePath });
const providerSchema = z.object({
  extends: z.literal("claude").optional(),
  enabled: z.boolean().optional(),
  command: z.tuple([executablePath]),
  env: z.record(z.string(), z.string()).optional(),
});
const configSchema = z.object({
  agents: z.object({ providers: z.record(z.string(), z.unknown()) }),
});
const percentage = z.number().min(0).max(100).nullish();
const quotaWindow = z.object({
  utilization: percentage,
  utilization_precise: percentage,
  resets_at: z.iso.datetime({ offset: true }).nullish(),
}).nullish();
const weeklyModelLimit = z.object({
  kind: z.literal("weekly_scoped"),
  percent: percentage,
  percent_precise: percentage,
  resets_at: z.iso.datetime({ offset: true }).nullish(),
  scope: z.object({
    model: z.object({
      id: z.string().trim().min(1).nullish(),
      display_name: z.string().trim().min(1).nullish(),
    }),
    surface: z.null().optional(),
  }),
});
const usageResponse = z.object({
  rate_limits: z.object({
    five_hour: quotaWindow,
    seven_day: quotaWindow,
    seven_day_opus: quotaWindow,
    seven_day_sonnet: quotaWindow,
    limits: z.unknown(),
  }).nullish(),
});
const controlResponse = z.object({
  type: z.literal("control_response"),
  response: z.object({
    request_id: z.string(),
    subtype: z.string(),
    response: z.unknown().optional(),
  }),
});
const windows = [
  { field: "five_hour", id: "five_hour", label: "Session", shortLabel: "5h", hours: 5, summary: true },
  { field: "seven_day", id: "weekly", label: "Weekly", shortLabel: "wk", hours: 168, summary: true },
  { field: "seven_day_opus", id: "weekly_model_opus", label: "Weekly · Opus", shortLabel: "Opus", hours: 168, summary: false },
  { field: "seven_day_sonnet", id: "weekly_model_sonnet", label: "Weekly · Sonnet", shortLabel: "Sonnet", hours: 168, summary: false },
] as const;

async function configuredProvider() {
  const path = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "config.json");
  const config = configSchema.parse(JSON.parse(await readFile(path, "utf8")));
  for (const id of ["claude", PROVIDER]) {
    const provider = providerSchema.safeParse(config.agents.providers[id]);
    if (!provider.success || provider.data.enabled === false) continue;
    if (id === PROVIDER && provider.data.extends !== "claude") continue;
    return { id, executable: normalize(provider.data.command[0]), env: provider.data.env ?? {} };
  }
  return null;
}

function defaultSshTarget(config: string) {
  const values = new Map<string, string>();
  for (const line of config.split(/\r?\n/)) {
    if (/^\s*(?:#.*)?$/.test(line)) continue;
    const match = /^\s*(host|remote_claude|forward_claude_env|detach_timeout)\s*=\s*([^#]+?)\s*(?:#.*)?$/.exec(line);
    if (!match || values.has(match[1])) return null;
    values.set(match[1], match[2]);
  }
  const host = /^(["'])([a-zA-Z0-9_][a-zA-Z0-9_.@-]*)\1$/.exec(values.get("host") ?? "")?.[2];
  const claude = /^(["'])(\/[a-zA-Z0-9_./-]+)\1$/.exec(values.get("remote_claude") ?? "")?.[2];
  if (!host || !claude || (values.has("forward_claude_env") && values.get("forward_claude_env") !== "false")) return null;
  return { host, claude };
}

async function usageTransport(provider: NonNullable<Awaited<ReturnType<typeof configuredProvider>>>) {
  const env = { ...process.env, ...provider.env };
  const configPath = join(env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "Claudette-Windows", "config.toml");
  const config = await readFile(configPath, "utf8").catch(() => "");
  const envOverrides = ROUTING_ENV.map((name) => env[name]?.trim() ?? "");
  const target = envOverrides.some(Boolean) || Object.keys(provider.env).length ? null : defaultSshTarget(config);
  const key = hashAccountKey(JSON.stringify([provider.executable, config, envOverrides, provider.env]));
  if (!target) return { key, env, command: provider.executable, args: CLAUDE_USAGE_ARGS, direct: false };

  const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
  const remoteCommand = "cd /tmp && CLAUDE_CODE_DISABLE_CLAUDE_MDS=1 exec /usr/bin/timeout -k 2s 34s " +
    [target.claude, ...CLAUDE_USAGE_ARGS].map(quote).join(" ");
  const args = [
    "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ClearAllForwardings=yes",
    "-o", "ForwardAgent=no", "-o", "ConnectTimeout=5", "-o", "ServerAliveInterval=10",
    "-o", "ServerAliveCountMax=2", "-T", "--", target.host, remoteCommand,
  ];
  return { key, env, command: "ssh.exe", args, direct: true };
}

async function removeUsageWorkspace(workspace: string) {
  for (let attempt = 1; attempt <= WORKSPACE_REMOVE_ATTEMPTS; attempt += 1) {
    try {
      await rmdir(workspace);
      return;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === "ENOENT") return;
      if (attempt === WORKSPACE_REMOVE_ATTEMPTS || (code !== "EBUSY" && code !== "EPERM")) {
        console.warn("Could not remove the Claudette usage workspace", error);
        return;
      }
      await delay(WORKSPACE_REMOVE_RETRY_MS, undefined, { ref: false });
    }
  }
}

type UsageTransport = Awaited<ReturnType<typeof usageTransport>>;

async function queryClaudeUsage(transport: UsageTransport, signal: AbortSignal) {
  const workspace = transport.direct ? undefined : await mkdtemp(join(tmpdir(), "claudette-usage-"));
  try {
    return await queryUsageProcess(transport, workspace, signal);
  } finally {
    if (workspace) void removeUsageWorkspace(workspace);
  }
}

function queryUsageProcess({ command, args, env, direct }: UsageTransport, cwd: string | undefined, signal: AbortSignal) {
  signal.throwIfAborted();
  const child = spawn(command, args, { cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const output = createInterface({ input: child.stdout });
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  let initializedAt: number | undefined;
  const startedAt = Date.now();

  const result = new Promise<z.output<typeof usageResponse>>((resolve, reject) => {
    const request = (subtype: string) => child.stdin.write(JSON.stringify({
      type: "control_request",
      request_id: subtype,
      request: { subtype },
    }) + "\n");
    const phase = () => initializedAt === undefined ? "Claude 初始化" : "Claude 额度接口";
    abort = () => reject(new Error("额度查询已取消。"));
    signal.addEventListener("abort", abort, { once: true });
    child.once("error", () => reject(new Error(direct ? "无法启动 Claudette 的 SSH 额度查询。" : "无法启动 Claudette。")));
    child.stdin.on("error", () => reject(new Error(`${phase()}：连接提前关闭。`)));
    output.once("close", () => reject(new Error(`${phase()}：进程提前退出。`)));
    output.on("line", (line) => {
      let message: unknown;
      try {
        message = JSON.parse(line);
      } catch {
        return;
      }
      const parsed = controlResponse.safeParse(message);
      if (!parsed.success) return;
      const { request_id: id, subtype, response } = parsed.data.response;
      if (id !== "initialize" && id !== "get_usage") return;
      if (subtype !== "success") {
        reject(new Error(id === "initialize" ? "Claude Code 初始化失败。" : "Claude Code 拒绝了额度查询。"));
        return;
      }
      if (id === "initialize") {
        if (initializedAt !== undefined) return;
        initializedAt = Date.now();
        request("get_usage");
      } else {
        const usage = usageResponse.safeParse(response);
        if (!usage.success) {
          reject(new Error("Claude Code 返回了无法识别的额度数据。"));
          return;
        }
        const end = Date.now();
        const initialized = initializedAt ?? startedAt;
        console.info(`[claudette-usage] ${direct ? "SSH" : "Claudette SDK"} initialize=${initialized - startedAt}ms quota=${end - initialized}ms`);
        resolve(usage.data);
      }
    });
    timer = setTimeout(() => reject(new Error(`${phase()}超时，请稍后刷新。`)), QUERY_TIMEOUT_MS);
    request("initialize");
  });

  return result.finally(async () => {
    clearTimeout(timer);
    if (abort) signal.removeEventListener("abort", abort);
    output.close();
    child.stdin.end();
    const exited = await Promise.race([closed.then(() => true), delay(EXIT_GRACE_MS, false, { ref: false })]);
    if (!exited) {
      void terminateProcess(child).catch((error) => {
        console.warn("Could not stop the Claudette usage process tree", error);
        child.kill();
      });
      await Promise.race([closed, delay(EXIT_GRACE_MS, undefined, { ref: false })]);
    }
  });
}

type UsageSample = Extract<UsageReport, { status: "available" }> & { observedAt: string };
type UsageQueryState = {
  key: string;
  controller: AbortController;
  pending?: Promise<UsageReport>;
  last?: UsageSample;
  deferred: boolean;
  deferredResult?: { report: UsageReport; completedAt: number };
};

function usageReport(usage: z.output<typeof usageResponse>): UsageReport {
  const reports = windows.flatMap(({ field, id, label, shortLabel, hours, summary }) => {
    const window = usage.rate_limits?.[field];
    const used = window?.utilization_precise ?? window?.utilization;
    if (used == null && !window?.resets_at) return [];
    return [windowFromUsedPct({
      id, label, shortLabel, summary,
      utilizationPct: used,
      durationSeconds: hours * 3600,
      resetsAt: window?.resets_at,
      tone: toneFromUsedPct(used ?? null),
    })];
  });
  const limits = usage.rate_limits?.limits;
  const windowIds = new Set(reports.map(({ id }) => id));
  for (const rawLimit of Array.isArray(limits) ? limits : []) {
    const parsed = weeklyModelLimit.safeParse(rawLimit);
    if (!parsed.success) continue;
    const limit = parsed.data;
    const model = limit.scope.model;
    const name = model.display_name ?? model.id;
    if (!name) continue;
    const id = `weekly_model_${model.id ?? name.toLowerCase().replace(/\s+/g, "_")}`;
    const used = limit.percent_precise ?? limit.percent;
    if (windowIds.has(id) || (used == null && !limit.resets_at)) continue;
    windowIds.add(id);
    reports.push(windowFromUsedPct({
      id, label: `Weekly · ${name}`, shortLabel: name,
      summary: name.toLowerCase() === "fable",
      utilizationPct: used,
      durationSeconds: 7 * 86400,
      resetsAt: limit.resets_at,
      tone: toneFromUsedPct(used ?? null),
    }));
  }
  if (!reports.length) {
    return unavailable({ kind: "no_quota", detail: "Debian 上的 Claude Code 未返回订阅额度。" });
  }
  return { status: "available", observedAt: new Date().toISOString(), windows: reports };
}

function usableSample(sample: UsageSample | undefined, maxAge: number): UsageSample | undefined {
  const now = Date.now();
  if (!sample || now - Date.parse(sample.observedAt) > maxAge) return undefined;
  const validWindows = sample.windows.filter(({ resetsAt }) => !resetsAt || Date.parse(resetsAt) > now);
  return validWindows.length ? { ...sample, windows: validWindows } : undefined;
}

async function refreshQuota(state: UsageQueryState, transport: UsageTransport): Promise<UsageReport> {
  if (!state.pending) {
    const completed = state.deferredResult;
    state.deferredResult = undefined;
    if (completed && Date.now() - completed.completedAt <= DEFERRED_RESULT_MS) {
      if (completed.report.status !== "available") return completed.report;
      const usable = usableSample(state.last, DEFERRED_RESULT_MS);
      if (usable) return usable;
    }
    state.deferred = false;
    state.pending = queryClaudeUsage(transport, state.controller.signal)
      .then((usage) => {
        const report = usageReport(usage);
        if (report.status === "available" && report.observedAt) state.last = { ...report, observedAt: report.observedAt };
        else state.last = undefined;
        return report;
      })
      .catch((error: unknown): UsageReport => ({
        status: "error",
        error: error instanceof Error ? error.message : "Claudette 额度查询失败。",
      }))
      .then((report) => {
        if (state.deferred) state.deferredResult = { report, completedAt: Date.now() };
        return report;
      })
      .finally(() => { state.pending = undefined; });
  }

  const result = await Promise.race([state.pending, delay(PASEO_WAIT_MS, null, { ref: false })]);
  if (result) {
    state.deferredResult = undefined;
    return result;
  }
  state.deferred = true;
  const last = usableSample(state.last, MAX_STALE_SAMPLE_MS);
  if (!last) return { status: "error", error: "Debian 仍在查询额度，稍后刷新可读取结果。" };
  return {
    ...last,
    details: [{ id: "refresh_status", label: "查询状态", value: "Debian 仍在查询，显示上次读数。", tone: "warning" }],
  };
}

export default function register(server: PluginServerContext) {
  let active: UsageQueryState | undefined;
  server.registerUsageSource({
    id: "claudette-usage",
    label: "Claudette",
    icon: "claude.svg",
    providers: [PROVIDER, "claude"],
    refresh: "manual",
    input: inputSchema,
    async discover(scope) {
      if (process.platform !== "win32") return [];
      const provider = await configuredProvider();
      if (!provider) return [];
      const { id, executable } = provider;
      if (scope.kind === "session") {
        if (scope.provider !== "claude" && scope.provider !== PROVIDER) return [];
        const launch = scope.launch?.command;
        if (launch && normalize(launch).toLowerCase() !== executable.toLowerCase()) return [];
        if (!launch && (scope.provider !== PROVIDER || id !== PROVIDER)) return [];
      }
      return [{
        key: hashAccountKey(executable.toLowerCase()),
        label: "Claude (Debian)",
        harness: "Claudette Windows",
        provider: id,
        input: { executable },
      }];
    },
    async fetch(input) {
      const { executable } = inputSchema.parse(input);
      const provider = await configuredProvider();
      if (!provider || provider.executable !== executable) {
        return { status: "error", error: "The Claudette provider configuration changed. Reopen Usage and refresh." };
      }
      const transport = await usageTransport(provider);
      if (active?.key !== transport.key) {
        active?.controller.abort();
        active = { key: transport.key, controller: new AbortController(), deferred: false };
      }
      return refreshQuota(active, transport);
    },
  });
  return () => { active?.controller.abort(); };
}
