// Ported from T3 Code (MIT, Copyright (c) 2026 T3 Tools Inc.):
// apps/web/src/components/usage/UsageModelDialog.tsx.
import type { PluginTheme } from "@getpaseo/plugin";
import { View } from "react-native";
import type { UsageResolution } from "../shared/usage.js";
import { Dialog, DialogPanel } from "./Dialog.js";
import type { ModelTotals, UsageOverview } from "./aggregate.js";
import { formatPercent } from "./format.js";
import { tokenStats } from "./modelDetails.js";
import { PROVIDER_LABELS, ProviderMark } from "./providers.js";
import { space } from "./scale.js";
import { UsageChart } from "./UsageChart.js";
import { UsageStats, UsageTypeBars } from "./UsageDialogSections.js";
import type { ChartStyle } from "./usagePreferences.js";

type DialogProps = {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly model: ModelTotals;
  /** The model's own buckets, summarized as the screen summarizes all of them. */
  readonly usage: UsageOverview;
};

export function ModelDialog({
  onClose,
  ...props
}: DialogProps & {
  readonly resolution: UsageResolution;
  readonly chartStyle?: ChartStyle;
  readonly onClose: () => void;
}) {
  const { theme, compact, model, usage } = props;
  const label = PROVIDER_LABELS[model.provider];
  return (
    <Dialog
      theme={theme}
      title={model.model}
      icon={<ProviderMark provider={model.provider} size={20} theme={theme} />}
      description={`${label} · Token 占 ${formatPercent(model.tokenShare)}`}
      maxWidth={768}
      overlayFrom={640}
      onClose={onClose}
    >
      <DialogPanel>
        <View style={{ gap: space(8) }}>
          <UsageStats theme={theme} compact={compact} stats={tokenStats(model.totalTokens, usage)} />
          <UsageChart
            theme={theme}
            periods={usage.periods}
            providers={[model.provider]}
            metric="tokens"
            resolution={props.resolution}
            chartStyle={props.chartStyle}
          />
          <UsageTypeBars theme={theme} usage={usage} />
        </View>
      </DialogPanel>
    </Dialog>
  );
}
