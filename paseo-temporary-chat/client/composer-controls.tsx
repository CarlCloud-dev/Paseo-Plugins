import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Icon, ProviderIcon, ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";

type Colors = PluginWorkspacePanelProps["theme"]["colors"];
export const composerControlSize = 30;
export const composerLabelSize = 13;
const iconSize = 14;
const caretSize = 12;
const controlGap = 5;
const controlPadding = 6;

export function labeledControlWidth(textWidth: number) {
  return Math.ceil(textWidth + iconSize + caretSize + 2 * (controlGap + controlPadding));
}

interface ComposerControlProps {
  colors: Colors;
  label: string;
  value: string;
  icon: string;
  provider?: string;
  compact?: boolean;
  maxWidth?: number;
  expanded: boolean;
  disabled: boolean;
  onPress: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}

export function ComposerControl({
  colors, label, value, icon, provider, compact, maxWidth, expanded, disabled, onPress, onLayout,
}: ComposerControlProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}，当前 ${value}`}
      accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={onPress} onLayout={onLayout}
      style={({ pressed }) => ({
        flexDirection: "row", flexShrink: compact ? 0 : 1, alignItems: "center", gap: controlGap,
        height: composerControlSize, minWidth: compact ? composerControlSize : 46, maxWidth,
        paddingHorizontal: compact ? 0 : controlPadding, borderRadius: 7,
        justifyContent: compact ? "center" : undefined, opacity: disabled ? 0.6 : 1,
        backgroundColor: expanded || pressed ? colors.surface2 : undefined,
      })}>
      {provider ? <ProviderIcon provider={provider} size={iconSize} color={colors.foregroundMuted} />
        : <Icon name={icon} size={iconSize} color={colors.foregroundMuted} />}
      {!compact && (
        <>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: composerLabelSize, color: colors.foreground }}>{value}</Text>
          <Icon name="ChevronDown" size={caretSize} color={colors.foregroundMuted} />
        </>
      )}
    </Pressable>
  );
}

export interface ComposerChoice {
  value: string;
  label: string;
  description?: string;
  icon?: string;
}

interface ComposerChoiceMenuProps {
  colors: Colors;
  title: string;
  value: string;
  choices: ComposerChoice[];
  close: () => void;
  onSelect: (value: string) => void;
}

export function ComposerChoiceMenu({ colors, title, value, choices, close, onSelect }: ComposerChoiceMenuProps) {
  const hasIcons = choices.some((choice) => choice.icon);
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0, borderWidth: 1,
      borderColor: colors.border, borderRadius: 9, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 10, height: 35,
        borderBottomWidth: 1, borderColor: colors.border }}>
        <Text style={{ flex: 1, fontSize: 12, color: colors.foregroundMuted }}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`关闭${title}`} onPress={close} hitSlop={6}>
          <Icon name="X" size={14} color={colors.foregroundMuted} />
        </Pressable>
      </View>
      <ScrollView style={{ flex: 1, minHeight: 0 }}>
        {choices.map((choice) => {
          const selected = choice.value === value;
          return (
            <Pressable key={choice.value} accessibilityRole="button" accessibilityLabel={choice.label}
              accessibilityHint={choice.description} accessibilityState={{ selected }} onPress={() => onSelect(choice.value)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 34,
                paddingHorizontal: 10, backgroundColor: selected || pressed ? colors.surface2 : undefined })}>
              {hasIcons && (
                <View style={{ width: iconSize }}>
                  {choice.icon && <Icon name={choice.icon} size={iconSize} color={colors.foreground} />}
                </View>
              )}
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, color: colors.foreground }}>{choice.label}</Text>
              {selected && <Icon name="Check" size={14} color={colors.foregroundMuted} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
