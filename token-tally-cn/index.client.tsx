import type { PluginClientContext } from "@getpaseo/plugin/client";
import { HistorySettingsScreen } from "./client/HistorySettings.js";
import { UsageScreen } from "./client/UsageScreen.js";
import { USAGE_SCREEN_ID, UsageSidebarItem } from "./client/UsageSidebarItem.js";

export default function contribute(client: PluginClientContext) {
  const cleanups = [
    client.addScreen({ id: USAGE_SCREEN_ID, title: "用量统计", Component: UsageScreen }),
    client.addSidebarHeaderItem({ id: "usage", title: "用量统计", Component: UsageSidebarItem }),
    client.addSettingsScreen({
      id: "history",
      title: "用量历史",
      icon: "History",
      Component: HistorySettingsScreen,
    }),
    client.addCommandCenterItem({
      id: "open-usage",
      title: "打开用量统计",
      icon: "ChartArea",
      keywords: ["token", "tokens", "usage", "provider", "limits", "quota", "用量"],
      context: "global",
      onSelect: ({ openScreen }) => openScreen({ screenId: USAGE_SCREEN_ID }),
    }),
  ];
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
