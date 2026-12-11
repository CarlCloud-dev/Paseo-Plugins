import type { ProviderModel } from "@getpaseo/plugin/server/provider";
import { groupModels } from "../catalog";
import type { AcpConfigOption, AcpResumeSessionResult } from "./schema";

export function mergeAcpModels(
  catalog: readonly ProviderModel[],
  advertised: AcpResumeSessionResult["models"],
  options?: readonly AcpConfigOption[],
): readonly ProviderModel[] {
  const raw = new Map<string, ProviderModel>();
  for (const model of advertised?.availableModels ?? []) {
    const id = model.modelId ?? model.id;
    if (id && !raw.has(id)) raw.set(id, { id, label: model.name || id });
  }

  // Group native tier slugs; custom IDs are opaque, even if they end in "-high".
  const models = new Map(catalog.map((model) => [model.id, model]));
  const rows = [...raw.values()];
  for (const model of groupModels(rows.filter(({ id }) => !id.includes("/")))) {
    models.set(model.id, { ...model, isDefault: models.get(model.id)?.isDefault ?? false });
  }
  for (const model of rows.filter(({ id }) => id.includes("/"))) models.set(model.id, model);
  for (const choice of options?.find(({ id }) => id === "model")?.options ?? []) {
    const id = choice.value;
    if (id && !models.has(id)) models.set(id, { id, label: choice.name || id });
  }
  return [...models.values()];
}

export function selectedOption(options: readonly AcpConfigOption[] | undefined, id: string) {
  const value = options?.find((option) => option.id === id)?.currentValue;
  return typeof value === "string" ? value : undefined;
}
