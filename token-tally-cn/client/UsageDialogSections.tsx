import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import { tokenTypeSegments, type UsageOverview } from "./aggregate.js";
import { formatTokens } from "./format.js";
import type { ModelStat } from "./modelDetails.js";
import { space, TABULAR, TEXT, WEIGHT } from "./scale.js";
import { ShareBar } from "./ShareBar.js";
import { textStyles } from "./ui.js";

export function UsageStats({
  theme,
  compact,
  stats,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly stats: readonly ModelStat[];
}) {
  const text = textStyles(theme);
  const figure = {
    color: theme.colors.foreground,
    ...TEXT["2xl"],
    fontWeight: WEIGHT.semibold,
    fontVariant: TABULAR,
  };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space(4) }}>
      {stats.map((stat) => (
        <View
          key={stat.label}
          style={{ minWidth: compact ? "50%" : "25%", paddingRight: space(6), gap: space(0.5) }}
        >
          <Text style={text.label}>{stat.label}</Text>
          <Text style={figure}>{stat.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function UsageTypeBars({
  theme,
  usage,
}: {
  readonly theme: PluginTheme;
  readonly usage: UsageOverview;
}) {
  return (
    <ShareBar
      theme={theme}
      title="按类型统计 Token"
      segments={tokenTypeSegments(usage)}
      format={formatTokens}
    />
  );
}
