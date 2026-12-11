import type { usePaseo } from "@getpaseo/plugin/client";
import { z } from "zod";

export type Paseo = ReturnType<typeof usePaseo>;
export type ProviderEntry = Awaited<ReturnType<Paseo["providers"]["snapshot"]>>["entries"][number];
type ProviderModel = NonNullable<ProviderEntry["models"]>[number];
type ProviderMode = NonNullable<ProviderEntry["modes"]>[number];

// Permission icons recognized by Paseo 0.20.2's mode control.
const permissionIcons = new Set([
  "Bot", "Shield", "ShieldAlert", "ShieldCheck", "ShieldEllipsis", "ShieldOff", "ShieldPlus", "ShieldQuestionMark",
]);

export function permissionModeIcon(mode: ProviderMode | undefined) {
  if (!mode) return undefined;
  const icon = mode.icon ?? "ShieldCheck";
  return permissionIcons.has(icon) ? icon : undefined;
}

export const modelSelectionSchema = z.object({
  provider: z.string().min(1),
  modelId: z.string().min(1).optional(),
  thinkingOptionId: z.string().min(1).optional(),
  modeId: z.string().min(1).optional(),
});
export type ModelSelection = z.infer<typeof modelSelectionSchema>;

export function selectableModels(provider: ProviderEntry | undefined) {
  return provider?.models?.filter((model) => model.isSelectable !== false) ?? [];
}

export function findModel(models: ProviderModel[], id: string | undefined) {
  return id ? models.find((model) => model.id === id || model.aliases?.includes(id)) : undefined;
}

export function defaultModelSelection(provider: ProviderEntry, preferred?: ModelSelection | null): ModelSelection {
  const models = selectableModels(provider);
  const matching = preferred?.provider === provider.provider ? preferred : undefined;
  const model = findModel(models, matching?.modelId) ?? models.find((entry) => entry.isDefault) ?? models[0];
  const thinkingOptionId = model?.thinkingOptions?.find((option) => option.id === matching?.thinkingOptionId)?.id;
  return { provider: provider.provider, modelId: model?.id, thinkingOptionId };
}

export function modelLabel(provider: ProviderEntry | undefined, selection: ModelSelection) {
  return findModel(selectableModels(provider), selection.modelId)?.label ?? selection.modelId ?? "默认模型";
}

export function providerDefaultMode(provider: ProviderEntry | undefined, source?: ModelSelection | null) {
  if (!provider) return undefined;
  const modes = provider.modes ?? [];
  const inherited = source?.provider === provider.provider ? modes.find(({ id }) => id === source.modeId) : undefined;
  return inherited ?? modes.find(({ id }) => id === provider.defaultModeId);
}

export async function getConversationPermissions(paseo: Paseo, provider: string, cwd: string, requestedMode?: string) {
  if (!requestedMode) return {};
  const response = await paseo.providers.listModes(provider, { cwd });
  if (response.error && !response.modes?.length) {
    throw new Error(`无法读取 Provider 的权限模式。${response.error}`);
  }
  if (!response.modes?.some(({ id }) => id === requestedMode)) throw new Error("所选权限模式已不可用，请重新选择。");
  return { modeId: requestedMode };
}
