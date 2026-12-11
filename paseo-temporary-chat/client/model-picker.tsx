import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Icon, ProviderIcon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { findModel, selectableModels, type ModelSelection, type ProviderEntry } from "./providers";

interface ModelPickerProps {
  theme: PluginWorkspacePanelProps["theme"];
  providers: ProviderEntry[];
  selection: ModelSelection | null;
  loading: boolean;
  error: boolean;
  showDescriptions: boolean;
  close: () => void;
  refresh: () => void;
  onSelect: (selection: ModelSelection) => void;
}

export function ModelPicker({ theme, providers, selection, loading, error, showDescriptions, close, refresh, onSelect }: ModelPickerProps) {
  const { colors } = theme;
  const [activeId, setActiveId] = useState(selection?.provider);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const provider = providers.find((entry) => entry.provider === activeId) ?? providers[0];
  const query = search.trim().toLowerCase();
  const allModels = selectableModels(provider);
  const offering = provider?.shownModels?.map((id) => findModel(allModels, id)?.id).filter(Boolean);
  const featuredIds = new Set(offering?.length ? offering : allModels.slice(0, 4).map(({ id }) => id));
  if (selection?.provider === provider?.provider && selection?.modelId) featuredIds.add(selection.modelId);
  const hiddenCount = allModels.filter(({ id }) => !featuredIds.has(id)).length;
  const groups = query ? providers.map((entry) => ({
    entry,
    models: selectableModels(entry).filter((model) => [entry.label ?? entry.provider, model.label, model.id,
      model.description ?? "", ...(model.aliases ?? [])].join(" ").toLowerCase().includes(query)),
  })).filter(({ models }) => models.length > 0) : provider ? [{
    entry: provider,
    models: showAll ? allModels : allModels.filter(({ id }) => featuredIds.has(id)),
  }] : [];

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0, borderWidth: 1,
      borderColor: colors.border, borderRadius: 9, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 11,
        borderBottomWidth: 1, borderColor: colors.border }}>
        <Icon name="Search" size={14} color={colors.foregroundMuted} />
        <TextInput accessibilityLabel="搜索模型" placeholder="搜索模型…" placeholderTextColor={colors.foregroundMuted}
          value={search} onChangeText={setSearch} autoFocus
          onKeyPress={(event) => { if (event.nativeEvent.key === "Escape") close(); }}
          style={{ flex: 1, minWidth: 0, paddingVertical: 10, fontSize: 13, color: colors.foreground, outlineWidth: 0 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="关闭模型选择" onPress={close} style={{ paddingVertical: 8 }}>
          <Icon name="X" size={14} color={colors.foregroundMuted} />
        </Pressable>
      </View>

      {provider ? (
        <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
          <ScrollView style={{ flexBasis: "37%", maxWidth: 160, minWidth: 94, flexGrow: 0, borderRightWidth: 1,
            borderColor: colors.border, paddingVertical: 4 }} accessibilityLabel="Provider 列表">
            {providers.map((entry) => {
              const active = entry.provider === provider.provider && !query;
              return (
                <Pressable key={entry.provider} accessibilityRole="button" accessibilityState={{ selected: active }}
                  onPress={() => { setActiveId(entry.provider); setShowAll(false); setSearch(""); }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10,
                    minHeight: 34, backgroundColor: active || pressed ? colors.surface2 : undefined })}>
                  <ProviderIcon provider={entry.provider} size={15} color={colors.foregroundMuted} />
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, color: colors.foreground }}>{entry.label ?? entry.provider}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <ScrollView key={query ? "search" : provider.provider} style={{ flex: 1, minWidth: 0, paddingVertical: 4 }} accessibilityLabel="模型列表">
            {groups.map(({ entry, models }) => (
              <View key={entry.provider}>
                <Text numberOfLines={1} style={{ fontSize: 12, color: colors.foregroundMuted, paddingHorizontal: 10, paddingVertical: 7 }}>
                  {entry.label ?? entry.provider}
                </Text>
                {models.map((model) => {
                  const selected = entry.provider === selection?.provider && model.id === selection.modelId;
                  return (
                    <Pressable key={model.id} accessibilityRole="button" accessibilityState={{ selected }}
                      onPress={() => onSelect({
                        provider: entry.provider,
                        modelId: model.id,
                        thinkingOptionId: selected ? selection.thinkingOptionId : undefined,
                        modeId: entry.provider === selection?.provider ? selection.modeId : undefined,
                      })}
                      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 34,
                        paddingHorizontal: 10, backgroundColor: selected || pressed ? colors.surface2 : undefined })}>
                      <ProviderIcon provider={entry.provider} size={14} color={colors.foregroundMuted} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontSize: 13, color: colors.foreground }}>{model.label}</Text>
                        {showDescriptions && model.description ? (
                          <Text numberOfLines={1} style={{ fontSize: 11, color: colors.foregroundMuted }}>{model.description}</Text>
                        ) : null}
                      </View>
                      {selected && <Icon name="Check" size={14} color={colors.foregroundMuted} />}
                    </Pressable>
                  );
                })}
              </View>
            ))}
            {!query && hiddenCount > 0 && (
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAll }} onPress={() => setShowAll(!showAll)}
                style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 34, paddingHorizontal: 10 }}>
                <Icon name={showAll ? "ChevronDown" : "ChevronRight"} size={14} color={colors.foregroundMuted} />
                <Text style={{ fontSize: 12, color: colors.foregroundMuted }}>所有模型（{allModels.length}）</Text>
              </Pressable>
            )}
            {!query && allModels.length === 0 && (
              <Pressable accessibilityRole="button" onPress={() => onSelect({ provider: provider.provider })}
                style={{ minHeight: 34, justifyContent: "center", paddingHorizontal: 10 }}>
                <Text style={{ color: colors.foreground }}>默认模型</Text>
              </Pressable>
            )}
            {query && !groups.length && <Text style={{ padding: 12, color: colors.foregroundMuted }}>没有匹配的模型</Text>}
          </ScrollView>
        </View>
      ) : (
        <View style={{ padding: 12, gap: 8 }}>
          <Text style={{ color: error ? colors.statusDanger : colors.foregroundMuted }}>
            {error ? "读取 Provider 列表失败。" : loading ? "正在加载 Provider…" : "当前主机没有可用的 Provider。"}
          </Text>
          {!loading && <Pressable accessibilityRole="button" onPress={refresh}><Text style={{ color: colors.foreground }}>重新加载</Text></Pressable>}
        </View>
      )}
    </View>
  );
}
