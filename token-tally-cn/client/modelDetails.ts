// Ported from T3 Code (MIT, Copyright (c) 2026 T3 Tools Inc.):
// apps/web/src/components/usage/usageBreakdown.ts and UsageModelDialog.tsx.
import type { TokenSplit } from "./aggregate.js";
import { formatPercent, formatTokens } from "./format.js";

export interface ModelStat {
  readonly label: string;
  readonly value: string;
}

function cacheHitRate(tokens: TokenSplit): number | null {
  const input = tokens.uncachedInputTokens + tokens.cachedInputTokens + tokens.cacheCreationTokens;
  return input === 0 ? null : tokens.cachedInputTokens / input;
}

export function tokenStats(totalTokens: number, tokens: TokenSplit): readonly ModelStat[] {
  const stats = [{ label: "Token 总量", value: formatTokens(totalTokens) }];
  const hitRate = cacheHitRate(tokens);
  if (hitRate !== null) stats.push({ label: "缓存命中", value: formatPercent(hitRate) });
  return stats;
}
