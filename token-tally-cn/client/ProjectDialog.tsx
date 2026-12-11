import type { PluginTheme } from "@getpaseo/plugin";
import { View } from "react-native";
import type { UsageResolution } from "../shared/usage.js";
import type { UsageOverview } from "./aggregate.js";
import type { ProjectRow } from "./breakdown.js";
import { ModelBreakdownTable } from "./BreakdownTables.js";
import { Dialog, DialogPanel } from "./Dialog.js";
import { formatCount, formatPercent } from "./format.js";
import { tokenStats } from "./modelDetails.js";
import { space } from "./scale.js";
import { Section } from "./ui.js";
import { UsageChart } from "./UsageChart.js";
import { UsageStats, UsageTypeBars } from "./UsageDialogSections.js";
import type { ChartStyle } from "./usagePreferences.js";

export interface ProjectDialogProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly project: ProjectRow;
  readonly usage: UsageOverview;
  readonly resolution: UsageResolution;
  readonly chartStyle?: ChartStyle;
  readonly multiHost: boolean;
  readonly onClose: () => void;
}

function projectDescription(project: ProjectRow, multiHost: boolean): string {
  const sharePart = `Token 占 ${formatPercent(project.tokenShare)}`;
  const sessionsPart =
    project.sessions === null ? null : `${formatCount(project.sessions)} 个会话`;
  const machinesPart =
    multiHost && project.machines.length > 0
      ? `${formatCount(project.machines.length)} 台主机`
      : null;
  return [sharePart, sessionsPart, machinesPart].filter(Boolean).join(" \u00b7 ");
}

export function ProjectDialog({
  theme,
  compact,
  project,
  usage,
  resolution,
  chartStyle,
  multiHost,
  onClose,
}: ProjectDialogProps) {
  return (
    <Dialog
      theme={theme}
      title={project.name}
      description={projectDescription(project, multiHost)}
      maxWidth={768}
      overlayFrom={640}
      onClose={onClose}
    >
      <DialogPanel>
        <View style={{ gap: space(8) }}>
          <UsageStats theme={theme} compact={compact} stats={tokenStats(usage.totalTokens, usage)} />
          <UsageChart
            theme={theme}
            periods={usage.periods}
            providers={usage.providers.map((entry) => entry.provider)}
            metric="tokens"
            resolution={resolution}
            chartStyle={chartStyle}
          />
          <UsageTypeBars theme={theme} usage={usage} />
          <Section theme={theme} title="模型" gap={space(2)}>
            <ModelBreakdownTable
              theme={theme}
              compact={compact}
              metric="tokens"
              models={usage.models}
            />
          </Section>
        </View>
      </DialogPanel>
    </Dialog>
  );
}
