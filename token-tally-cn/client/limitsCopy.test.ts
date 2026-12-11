import { describe, expect, it } from "vitest";
import { formatDuration, formatResetsIn } from "./limitsCopy.js";

const now = Date.parse("2026-09-03T12:00:00.000Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe("formatDuration", () => {
  it("shows the two largest units, flooring each", () => {
    expect(formatDuration(5 * 24 * HOUR + 4 * HOUR + 59 * MINUTE)).toBe("5 天 4 小时");
    expect(formatDuration(24 * HOUR)).toBe("1 天 0 小时");
    expect(formatDuration(3 * HOUR + 40 * MINUTE + 59_000)).toBe("3 小时 40 分钟");
    expect(formatDuration(HOUR)).toBe("1 小时 0 分钟");
    expect(formatDuration(59 * MINUTE + 59_000)).toBe("59 分钟");
  });

  it("reads a past instant as zero minutes", () => {
    expect(formatDuration(-HOUR)).toBe("0 分钟");
  });
});

describe("formatResetsIn", () => {
  const at = (ms: number) => ({ resetsAt: new Date(now + ms).toISOString() });

  it("words a countdown in three styles", () => {
    expect(formatResetsIn(at(4 * HOUR + 5 * MINUTE), now)).toBe("4 小时 5 分钟后重置");
    expect(formatResetsIn(at(4 * HOUR + 5 * MINUTE), now, "in")).toBe("4 小时 5 分钟后");
    expect(formatResetsIn(at(4 * HOUR + 5 * MINUTE), now, "refill")).toBe("↻ 4 小时 5 分钟");
  });

  it("says when the reset is due or imminent", () => {
    expect(formatResetsIn(at(0), now, "refill")).toBe("正在重置");
    expect(formatResetsIn(at(-HOUR), now)).toBe("正在重置");
    expect(formatResetsIn(at(30_000), now, "refill")).toBe("即将重置");
  });

  it("has nothing to say without a reset clock", () => {
    expect(formatResetsIn({}, now)).toBeNull();
    expect(formatResetsIn({ resetsAt: "nonsense" }, now)).toBeNull();
  });
});
