import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useAgent, usePaseo, useTabState, useWorkspace, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { AgentChat, ComposerPill, Icon, ProviderIcon, TextInput } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { ComposerChoiceMenu, ComposerControl, composerControlSize, composerLabelSize, labeledControlWidth } from "./composer-controls";
import { openTemporaryAgent, type TemporaryChatRequest } from "./conversation";
import { ModelPicker } from "./model-picker";
import { defaultModelSelection, findModel, modelLabel, modelSelectionSchema, permissionModeIcon, providerDefaultMode, selectableModels } from "./providers";

const sessionState = z.object({
  agentId: z.string().min(1).optional(),
  sourceId: z.string().min(1).nullable().optional(),
  includeContext: z.boolean().optional(),
  selection: modelSelectionSchema.optional(),
  modelName: z.string().optional(),
});
type Picker = "model" | "thinking" | "mode";
const toolbarPadding = 8;
const toolbarGap = 6;
const controlsGap = 3;
const pickerGap = 4;
const modelLabelLimit = 200;

export function TemporaryChat({
  theme,
  layout,
  tab,
  workspaceId,
  watchClose,
}: PluginWorkspacePanelProps & { readonly watchClose: (agentId: string) => void }) {
  const paseo = usePaseo();
  const [session, setSession] = useTabState(tab, sessionState, {});
  const cwd = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const activeSourceId = useWorkspaceLayout(workspaceId, (state) => {
    if (state.panes.length === 0) return undefined;
    const findAgent = (tabId: string | null | undefined) => {
      const current = state.tabs.find(({ id }) => id === tabId);
      return current?.panelId === "paseo/agent" && typeof current.params.agentId === "string" ? current.params.agentId : null;
    };

    const focused = findAgent(state.focusedTabId);
    if (focused) return focused;
    const activeAgents = state.panes.filter(({ kind }) => kind === "main")
      .map(({ activeTabId }) => findAgent(activeTabId)).filter(Boolean);
    return activeAgents.length === 1 ? activeAgents[0] : null;
  });
  const sourceId = session.sourceId === undefined ? activeSourceId : session.sourceId;
  const source = useAgent(sourceId ?? "", (agent) => agent.background ? null : {
    provider: agent.provider,
    modelId: agent.model ?? undefined,
    thinkingOptionId: agent.thinkingOptionId ?? undefined,
    modeId: agent.currentModeId ?? undefined,
  });
  const [prompt, setPrompt] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [panelSize, setPanelSize] = useState({ width: 0, height: 0 });
  const [toolbarHeight, setToolbarHeight] = useState(composerControlSize + toolbarPadding);
  const [controlsWidth, setControlsWidth] = useState(0);
  const [buttonOffsets, setButtonOffsets] = useState<Partial<Record<Picker, number>>>({});
  const [labelWidths, setLabelWidths] = useState<Partial<Record<Picker, { text: string; width: number }>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const attempt = useRef<{ signature: string; key: string } | null>(null);

  const catalog = useQuery({
    queryKey: ["temporary-chat", "provider-catalog", cwd],
    queryFn: () => paseo.providers.snapshot({ cwd: cwd ?? undefined }),
    enabled: Boolean(cwd) && !session.agentId,
    staleTime: 15_000,
    refetchInterval: (query) => query.state.data?.entries.some((entry) => entry.enabled && entry.status === "loading")
      ? 1_500 : false,
    retry: 1,
  });
  const providers = catalog.data?.entries.filter((entry) => entry.enabled && entry.status === "ready") ?? [];
  const defaultProvider = providers.find((entry) => entry.provider === source?.provider) ?? providers[0];
  const selection = session.selection ?? (defaultProvider ? defaultModelSelection(defaultProvider, source) : null);
  const currentProvider = providers.find((entry) => entry.provider === selection?.provider);
  const currentModels = selectableModels(currentProvider);
  const currentModel = findModel(currentModels, selection?.modelId);
  const thinkingOptions = currentModel?.thinkingOptions ?? [];
  const defaultThinking = currentModel?.defaultThinkingOptionId ?? thinkingOptions.find((option) => option.isDefault)?.id;
  const thinking = thinkingOptions.find(({ id }) => id === (selection?.thinkingOptionId ?? defaultThinking));
  const modeOptions = currentProvider?.modes ?? [];
  const defaultMode = providerDefaultMode(currentProvider, source);
  const followsSourceMode = Boolean(defaultMode && source?.provider === currentProvider?.provider && source?.modeId === defaultMode.id);
  const modeOverride = modeOptions.find(({ id }) => id === selection?.modeId);
  const mode = modeOverride ?? defaultMode;
  const validSelection = Boolean(currentProvider && (currentModels.length === 0 || currentModel));
  const includeContext = Boolean(sourceId) && (session.includeContext ?? true);
  const selectedLabel = selection ? modelLabel(currentProvider, selection) : null;
  const loading = catalog.isPending || Boolean(catalog.data?.entries.some((entry) => entry.enabled && entry.status === "loading"));
  const { colors } = theme;

  useEffect(() => {
    if (session.agentId) watchClose(session.agentId);
  }, [session.agentId, watchClose]);

  useEffect(() => {
    if (!session.agentId && session.sourceId === undefined && activeSourceId !== undefined) {
      setSession({ ...session, sourceId: activeSourceId });
    }
  }, [activeSourceId, session, setSession]);

  async function send() {
    const text = prompt.trim();
    if (inFlight.current || !text || !cwd || !selection || !validSelection) return;
    const request: TemporaryChatRequest = {
      workspaceId,
      cwd,
      sourceId: includeContext ? sourceId ?? null : null,
      selection: {
        ...selection,
        modelId: currentModel?.id,
        thinkingOptionId: currentModel?.thinkingOptions?.find((option) => option.id === selection.thinkingOptionId)?.id,
        modeId: mode?.id,
      },
      prompt: text,
    };
    const signature = JSON.stringify(request);
    const previous = attempt.current;
    const key = previous?.signature === signature
      ? previous.key
      : `temporary-chat:${tab.id}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    attempt.current = { signature, key };
    inFlight.current = true;
    setBusy(true);
    setError("");
    setPicker(null);
    try {
      const agent = await openTemporaryAgent(paseo, request, key);
      watchClose(agent.id);
      setSession({ ...session, sourceId: sourceId ?? null, agentId: agent.id, selection: request.selection,
        modelName: selectedLabel ?? "默认模型" });
      setPrompt("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法开启临时聊天。");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (session.agentId) {
    return (
      <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0 }}>
        {session.selection && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6,
            borderBottomWidth: 1, borderColor: colors.border }}>
            <ProviderIcon provider={session.selection.provider} size={14} color={colors.foregroundMuted} />
            <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, color: colors.foregroundMuted }}>
              {session.modelName ?? session.selection.modelId ?? "默认模型"}
            </Text>
          </View>
        )}
        <AgentChat agentId={session.agentId} composer={{ controls: "none", placeholder: "继续提问…" }} />
      </View>
    );
  }

  const canSend = Boolean(cwd && validSelection && prompt.trim()) && !busy;
  const status = error || (session.selection && !validSelection && !loading ? "模型已不可用，请重新选择。" : "");
  const inset = layout.compact ? 8 : 12;
  const toolbarLabels = {
    model: selectedLabel ?? (loading ? "加载模型…" : "选择模型"),
    thinking: selection && thinkingOptions.length > 0 ? thinking?.label ?? "模型默认" : "",
    mode: selection && modeOptions.length > 0 ? mode?.label ?? "Agent 默认" : "",
  };
  const visibleControls = (["model", "thinking", "mode"] as const).filter((key) => toolbarLabels[key]);
  const labeledWidth = (key: Picker) => {
    const label = toolbarLabels[key];
    if (!label) return 0;
    const measured = labelWidths[key];
    const width = labeledControlWidth(measured?.text === label ? measured.width : label.length * 7);
    return key === "model" && visibleControls.length > 1 ? Math.min(modelLabelLimit, width) : width;
  };
  const fullToolbarWidth = visibleControls.reduce((width, key) => width + labeledWidth(key),
    controlsGap * (visibleControls.length - 1));
  const availableWidth = controlsWidth || panelSize.width - 2 * (inset + 1 + toolbarPadding) - toolbarGap - composerControlSize;
  const compactMode = Boolean(toolbarLabels.mode) && fullToolbarWidth > availableWidth;
  const widthWithCompactMode = fullToolbarWidth - (compactMode ? labeledWidth("mode") - composerControlSize : 0);
  const compactThinking = Boolean(toolbarLabels.thinking) && widthWithCompactMode > availableWidth;

  const toolbarTop = inset + 1 + toolbarHeight;
  const pickerBottom = toolbarTop + pickerGap;
  const pickerHeight = Math.min(360, Math.max(70, panelSize.height - pickerBottom - inset));
  const innerWidth = Math.max(0, panelSize.width - 2 * inset);
  const pickerWidth = picker === "model" ? innerWidth : Math.min(242, innerWidth);
  const triggerLeft = inset + 1 + toolbarPadding + (picker ? buttonOffsets[picker] ?? 0 : 0);
  const pickerLeft = Math.max(inset, Math.min(triggerLeft, panelSize.width - inset - pickerWidth));
  const isThinkingPicker = picker === "thinking";
  const choiceTitle = isThinkingPicker ? "思考等级" : "权限模式";
  const choiceOptions = isThinkingPicker ? [
    { value: "", label: "模型默认" },
    ...thinkingOptions.map(({ id, label, description }) => ({ value: id, label, description })),
  ] : [
    { value: "", label: followsSourceMode ? `跟随主会话（${defaultMode?.label}）`
      : `Agent 默认${defaultMode ? `（${defaultMode.label}）` : ""}`, icon: permissionModeIcon(defaultMode) },
    ...modeOptions.map((option) => ({ value: option.id, label: option.label,
      description: option.description, icon: permissionModeIcon(option) })),
  ];

  function togglePicker(next: Picker) {
    setPicker(picker === next ? null : next);
    if (picker !== next && next !== "thinking") void catalog.refetch();
  }

  function chooseOption(value: string) {
    if (!selection) return;
    const field = isThinkingPicker ? "thinkingOptionId" : "modeId";
    setSession({ ...session, selection: { ...selection, [field]: value || undefined } });
    setError("");
    setPicker(null);
  }

  function measureButton(key: Picker, x: number) {
    setButtonOffsets((previous) => previous[key] === x ? previous : { ...previous, [key]: x });
  }

  function measureLabel(key: Picker, width: number) {
    const text = toolbarLabels[key];
    setLabelWidths((previous) => previous[key]?.text === text && previous[key]?.width === width
      ? previous : { ...previous, [key]: { text, width } });
  }

  return (
    <View onLayout={({ nativeEvent }) => setPanelSize({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })}
      style={{ flex: 1, minHeight: 0, justifyContent: "flex-end", backgroundColor: colors.surface0, padding: inset }}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0 }}>
        <View style={{ width: 1200, alignItems: "flex-start" }}>
          {visibleControls.map((key) => (
            <Text key={`${key}:${toolbarLabels[key]}`} numberOfLines={1} style={{ fontSize: composerLabelSize }}
              onLayout={({ nativeEvent }) => measureLabel(key, nativeEvent.layout.width)}>{toolbarLabels[key]}</Text>
          ))}
        </View>
      </View>
      <View style={{ gap: 7 }}>
        {status ? <Text accessibilityRole="alert" style={{ fontSize: 12, color: colors.statusDanger }}>{status}</Text> : null}
        {sourceId && (
          <View style={{ alignSelf: "flex-start" }}>
            <ComposerPill label={includeContext ? "带上主会话" : "带上主会话 · 已关闭"}
              title={includeContext ? "关闭带上主会话" : "开启带上主会话"}
              icon={includeContext ? "Link2" : "Unlink"} disabled={busy}
              onPress={() => { setSession({ ...session, includeContext: !includeContext }); setError(""); }} />
          </View>
        )}
        <View style={{ backgroundColor: colors.surface1, borderColor: inputFocused ? colors.accent : colors.border,
          borderWidth: 1, borderRadius: 15 }}>
          <TextInput
            accessibilityLabel="临时聊天消息"
            placeholder="问点什么…"
            placeholderTextColor={colors.foregroundMuted}
            autoFocus
            multiline
            submitBehavior="submit"
            value={prompt}
            onChangeText={setPrompt}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onSubmitEditing={() => void send()}
            returnKeyType="send"
            editable={!busy}
            style={{ minHeight: 67, maxHeight: 160, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14,
              color: colors.foreground, outlineWidth: 0 }}
          />
          <View onLayout={({ nativeEvent }) => setToolbarHeight(nativeEvent.layout.height)}
            style={{ flexDirection: "row", alignItems: "center", gap: toolbarGap, paddingHorizontal: toolbarPadding, paddingBottom: toolbarPadding }}>
            <View onLayout={({ nativeEvent }) => setControlsWidth(nativeEvent.layout.width)}
              style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: controlsGap }}>
              <ComposerControl colors={colors} label="选择模型" value={toolbarLabels.model}
                icon="Cpu" provider={selection?.provider} maxWidth={visibleControls.length > 1 ? modelLabelLimit : undefined}
                expanded={picker === "model"} disabled={busy} onLayout={({ nativeEvent }) => measureButton("model", nativeEvent.layout.x)}
                onPress={() => togglePicker("model")} />
              {toolbarLabels.thinking && (
                <ComposerControl colors={colors} label="思考等级" value={toolbarLabels.thinking} icon="Brain"
                  compact={compactThinking} expanded={picker === "thinking"} disabled={busy}
                  onLayout={({ nativeEvent }) => measureButton("thinking", nativeEvent.layout.x)} onPress={() => togglePicker("thinking")} />
              )}
              {toolbarLabels.mode && (
                <ComposerControl colors={colors} label="权限模式" value={toolbarLabels.mode} icon={permissionModeIcon(mode) ?? "Bot"}
                  compact={compactMode} expanded={picker === "mode"} disabled={busy}
                  onLayout={({ nativeEvent }) => measureButton("mode", nativeEvent.layout.x)} onPress={() => togglePicker("mode")} />
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="发送临时聊天"
              disabled={!canSend}
              onPress={() => void send()}
              style={{ width: composerControlSize, height: composerControlSize, borderRadius: composerControlSize / 2, alignItems: "center", justifyContent: "center",
                backgroundColor: canSend ? colors.accent : colors.surface2 }}
            >
              {busy ? <ActivityIndicator size="small" color={colors.foregroundMuted} />
                : <Icon name="ArrowUp" size={16} color={canSend ? colors.accentForeground : colors.foregroundMuted} />}
            </Pressable>
          </View>
        </View>
      </View>
      {picker && (
        <>
          <Pressable accessible={false} style={[StyleSheet.absoluteFill, { bottom: toolbarTop }]} onPress={() => setPicker(null)} />
          <View style={{ position: "absolute", left: pickerLeft, width: pickerWidth,
            bottom: pickerBottom, height: picker === "model" ? pickerHeight : Math.min(pickerHeight, 37 + 34 * choiceOptions.length),
            borderRadius: 9, shadowColor: colors.border, shadowRadius: 12,
            shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.7 }}>
            {picker === "model" ? (
              <ModelPicker theme={theme} providers={providers} selection={validSelection ? selection : null}
                loading={loading} error={catalog.isError} showDescriptions={panelSize.width >= 420} close={() => setPicker(null)}
                refresh={() => { void catalog.refetch(); }}
                onSelect={(next) => { setSession({ ...session, selection: next }); setError(""); setPicker(null); }} />
            ) : (
              <ComposerChoiceMenu colors={colors} title={choiceTitle}
                value={isThinkingPicker ? selection?.thinkingOptionId ?? "" : modeOverride?.id ?? ""}
                choices={choiceOptions} close={() => setPicker(null)} onSelect={chooseOption} />
            )}
          </View>
        </>
      )}
    </View>
  );
}
