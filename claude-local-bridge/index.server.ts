import { homedir } from "node:os";
import { win32 } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { runAcpProvider } from "@getpaseo/plugin/server/acp";

export default function contribute(server: PluginServerContext) {
  if (process.platform !== "win32") return;

  const localAppData = process.env.LOCALAPPDATA || win32.join(homedir(), "AppData", "Local");
  const entry = process.env.CLAUDE_BRIDGE_ENTRY ??
    win32.join(localAppData, "Programs", "Claude-Local-Bridge", "src", "main.mjs");
  const node = process.env.CLAUDE_BRIDGE_NODE ??
    win32.join(process.env.ProgramFiles || "C:/Program Files", "nodejs", "node.exe");
  server.registerProvider(runAcpProvider({
    id: "claude-local-bridge",
    label: "Claude Local Bridge",
    description: "Debian Claude Code with Windows workspace tools over SSH",
    command: [node, entry, "acp"],
    acpOptions: {
      protocol: "v1",
      startupTimeoutMs: 60_000,
      perModelThinkingOptions: true,
      includeToolCall: ({ id }) => !id.startsWith("approval-"),
    },
    transformers: [{
      toolCall(call) {
        const filePath = call.locations[0];
        const input = call.input;
        if (!filePath || !input || typeof input !== "object" || Array.isArray(input)) return call;
        if (call.status === "failed") {
          return { ...call, detail: { type: "unknown", input, output: call.output } };
        }
        if (call.title === "Read") {
          return { ...call, detail: {
            type: "read", filePath,
            content: typeof call.output === "string" ? call.output : undefined,
            offset: typeof input.offset === "number" ? input.offset : undefined,
            limit: typeof input.limit === "number" ? input.limit : undefined,
          } };
        }
        if (call.title === "Write" && typeof input.content === "string") {
          return { ...call, detail: { type: "write", filePath, content: input.content.slice(0, 16_000) } };
        }
        if (call.title === "Edit" && typeof input.old_string === "string" && typeof input.new_string === "string") {
          return { ...call, detail: {
            type: "edit", filePath, oldString: input.old_string.slice(0, 16_000), newString: input.new_string.slice(0, 16_000),
          } };
        }
        return call;
      },
      sessionOpen({ systemPrompt }) {
        return {
          metadata: {
            "claude-local-bridge/persistOnOpen": true,
            ...(systemPrompt ? { "claude-local-bridge/systemPrompt": systemPrompt } : {}),
          },
        };
      },
    }],
  }));

  return () => {};
}
