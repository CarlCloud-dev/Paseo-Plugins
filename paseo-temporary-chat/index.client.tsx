import type { PluginClientContext } from "@getpaseo/plugin/client";
import { TemporaryChat } from "./client/temporary-chat";

export default function contribute(client: PluginClientContext) {
  const watches = new Map<string, () => void>();
  const removePanel = client.addWorkspacePanel({
    id: "chat",
    title: "临时聊天",
    icon: "MessageCircle",
    locations: ["explorer"],
    Component: (props) => (
      <TemporaryChat
        {...props}
        watchClose={(agentId) => {
          const key = props.tab.id;
          if (watches.has(key)) return;
          const layout = client.workspaceLayout(props.workspaceId);

          const closeIfRemoved = () => {
            const state = layout.get();
            // A workspace that is still loading can briefly report an empty layout.
            if (state.panes.length === 0 || state.tabs.some((tab) => tab.id === key)) return;
            watches.get(key)?.();
            watches.delete(key);
            void client.paseo.agents.ref(agentId).archive().catch((error: unknown) => {
              console.error("[paseo-temporary-chat] Could not archive closed chat", error);
            });
          };

          watches.set(key, layout.subscribe(closeIfRemoved));
          closeIfRemoved();
        }}
      />
    ),
  });
  return () => {
    removePanel();
    for (const unsubscribe of watches.values()) unsubscribe();
    watches.clear();
  };
}
