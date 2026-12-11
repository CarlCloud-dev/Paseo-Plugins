/** @vitest-environment jsdom */
import type { PluginTheme } from "@getpaseo/plugin";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterMenu, SelectMenu } from "./ui.js";

vi.mock("@getpaseo/plugin/client/ui", () => ({
  Icon: () => null,
  TextInput: ({
    accessibilityLabel,
    value,
    onChangeText,
  }: {
    readonly accessibilityLabel?: string;
    readonly value?: string;
    readonly onChangeText?: (value: string) => void;
  }) => (
    <input
      aria-label={accessibilityLabel}
      value={value}
      onChange={(event) => onChangeText?.(event.target.value)}
    />
  ),
}));

const theme: PluginTheme = {
  colors: {
    surface0: "#ffffff",
    surface1: "#f5f5f5",
    surface2: "#e8e8e8",
    border: "#d0d0d0",
    foreground: "#111111",
    foregroundMuted: "#666666",
    accent: "#6b4ce6",
    accentForeground: "#ffffff",
    statusSuccess: "#15803d",
    statusWarning: "#b45309",
    statusDanger: "#b91c1c",
  },
};

afterEach(cleanup);

describe("FilterMenu", () => {
  it("renders machine names with detail text stacked cleanly below, supports search, footer, Escape, and outside dismiss", () => {
    const toggleAll = vi.fn();
    const toggleWsl = vi.fn();
    const openPrices = vi.fn();

    render(
      <div>
        <button type="button">Outside target</button>
        <FilterMenu
          theme={theme}
          label="All machines"
          accessibilityLabel="Apply to: All machines"
          searchable="Search machines"
          outline
          all={{ label: "All machines", checked: true, onPress: toggleAll }}
          options={[
            { key: "local", label: "workstation-a", checked: true, onPress: vi.fn() },
            {
              key: "wsl",
              label: "laptop-wsl",
              checked: true,
              detail: "has no Token Tally plugin",
              onPress: toggleWsl,
            },
          ]}
          footer={{ label: "Model prices", icon: "SlidersHorizontal", onPress: openPrices }}
        />
      </div>,
    );

    const trigger = screen.getByRole("button", { name: "Apply to: All machines" });
    fireEvent.click(trigger);

    expect(screen.getByRole("checkbox", { name: "laptop-wsl" })).toBeTruthy();
    expect(screen.getByText("has no Token Tally plugin")).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "laptop-wsl" }));
    expect(toggleWsl).toHaveBeenCalledOnce();

    fireEvent.change(screen.getByLabelText("Search machines"), { target: { value: "nomatch" } });
    expect(screen.getByText("没有匹配结果。")).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: "模型价格" }));
    expect(openPrices).toHaveBeenCalledOnce();
    expect(screen.queryByRole("checkbox", { name: "全部主机" })).toBeNull();

    // Reopen and close with Escape.
    fireEvent.click(trigger);
    expect(screen.getByRole("checkbox", { name: "全部主机" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("checkbox", { name: "全部主机" })).toBeNull();

    // Reopen and close via outside pointerdown.
    fireEvent.click(trigger);
    expect(screen.getByRole("checkbox", { name: "全部主机" })).toBeTruthy();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside target" }));
    expect(screen.queryByRole("checkbox", { name: "全部主机" })).toBeNull();
  });
});

describe("SelectMenu", () => {
  it("opens a menu, selects an option, closes on selection, Escape, and outside pointerdown", () => {
    const onChange = vi.fn();
    render(
      <div>
        <button type="button">Outside</button>
        <SelectMenu
          theme={theme}
          label="Usage metric"
          value="cost"
          onChange={onChange}
          options={[
            { value: "cost", label: "Cost" },
            { value: "tokens", label: "Tokens" },
            { value: "limits", label: "Limits" },
          ]}
        />
      </div>,
    );

    const trigger = screen.getByRole("button", { name: "统计指标" });
    expect(trigger.textContent).toContain("费用");

    fireEvent.click(trigger);
    expect(screen.getByRole("menu", { name: "统计指标" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Token" }));
    expect(onChange).toHaveBeenCalledWith("tokens");
    expect(screen.queryByRole("menu", { name: "统计指标" })).toBeNull();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "统计指标" })).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("menu", { name: "统计指标" })).toBeNull();
  });

  it("supports ArrowDown/ArrowUp keyboard navigation, restores focus on Escape, and closes other open menus", () => {
    const onRangeChange = vi.fn();
    const onMetricChange = vi.fn();
    render(
      <div>
        <SelectMenu
          theme={theme}
          label="Usage period"
          value="24h"
          onChange={onRangeChange}
          options={[
            { value: "24h", label: "Past 24h" },
            { value: "7d", label: "7 days" },
          ]}
        />
        <SelectMenu
          theme={theme}
          label="Usage metric"
          value="cost"
          onChange={onMetricChange}
          options={[
            { value: "cost", label: "Cost" },
            { value: "tokens", label: "Tokens" },
            { value: "limits", label: "Limits" },
          ]}
        />
      </div>,
    );

    const periodTrigger = screen.getByRole("button", { name: "统计时段" });
    const metricTrigger = screen.getByRole("button", { name: "统计指标" });

    // Open period menu, then open metric menu -> period closes automatically.
    fireEvent.click(periodTrigger);
    expect(screen.getByRole("menu", { name: "统计时段" })).toBeTruthy();

    metricTrigger.focus();
    fireEvent.keyDown(metricTrigger, { key: "ArrowDown" });
    expect(screen.queryByRole("menu", { name: "统计时段" })).toBeNull();
    expect(screen.getByRole("menu", { name: "统计指标" })).toBeTruthy();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("费用");

    // ArrowDown moves to Tokens, Escape closes and returns focus to trigger.
    fireEvent.keyDown(screen.getByRole("menu", { name: "统计指标" }), { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Token");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "统计指标" })).toBeNull();
    expect(document.activeElement).toBe(metricTrigger);
  });
});
