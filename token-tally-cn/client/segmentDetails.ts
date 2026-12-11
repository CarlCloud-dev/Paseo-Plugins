// Ported from T3 Code (MIT, Copyright (c) 2026 T3 Tools Inc.): the rows of SegmentPopover in
// apps/web/src/components/usage/UsageLimitsPooled.tsx.
import {
  paceRemainingPercent,
  remainingPercent,
  type LimitPoolMember,
  type LimitPoolReset,
} from "./limits.js";
import { formatResetsIn } from "./limitsCopy.js";
import {
  formatUpcoming,
  newRequestId,
  resetCreditChoices,
  type ResetCreditChoice,
} from "./resetCredits.js";

export interface DetailRow {
  readonly label: string;
  readonly value: string;
}

export interface SegmentDetailModel {
  readonly title: string;
  readonly email: string | undefined;
  /** Plan and source; empty when Paseo reports neither. */
  readonly account: readonly DetailRow[];
  readonly window: readonly DetailRow[];
  readonly choices: readonly ResetCreditChoice[];
}

const row = (label: string, value: string | null | undefined): DetailRow[] =>
  value ? [{ label, value }] : [];

export function segmentDetails(
  member: LimitPoolMember,
  reset: LimitPoolReset | undefined,
  now: number,
): SegmentDetailModel {
  const { account, window } = member;
  const timeLeft = paceRemainingPercent(window, now);
  const resetsIn = formatResetsIn(window, now, "in");
  const resets = window.resetsAt
    ? [formatUpcoming(window.resetsAt, now), resetsIn].filter(Boolean).join(" · ")
    : null;
  return {
    // The email gets its own line, so the title is the provider alone.
    title: account.email ? account.providerLabel : account.displayName,
    email: account.email,
    account: [...row("套餐", account.planLabel), ...row("来源", account.source)],
    window: [
      { label: "剩余", value: `${remainingPercent(window)}%` },
      ...row("重置", resets),
      ...row("按时间进度", timeLeft === null ? null : `按进度应剩余 ${timeLeft}%`),
      ...row(
        "预计恢复",
        reset && reset.restoresPercent > 0 ? `恢复总额度的 ${reset.restoresPercent}%` : null,
      ),
    ],
    choices: account.resetCredits ? resetCreditChoices(account.resetCredits, now) : [],
  };
}

export interface RedeemAttempt {
  readonly key: string;
  readonly requestId: string;
}

/**
 * The attempt to send for `choice`: the unsettled one for the same credit keeps its idempotency
 * key, so retrying after a failure cannot spend a second credit.
 */
export function redeemAttempt(
  previous: RedeemAttempt | null,
  choice: ResetCreditChoice,
  random: () => number,
): RedeemAttempt {
  const key = `${choice.provider}:${choice.email ?? ""}:${choice.key}`;
  return previous?.key === key ? previous : { key, requestId: newRequestId(random) };
}
