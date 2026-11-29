# Payday Allocation — Nominal Flow Audit

**Date:** 2026-11-29  
**Scope:** PRD Payday Allocation Audit & Hardening  
**Environment:** local/CI only — no production writes

## 1. Nominal flow (input → settlement)

| Stage | Inputs | Outputs | Nominal class |
| --- | --- | --- | --- |
| 1. Pay cycle | `paydayDay`, `now` | `cycle.start/end`, `target` current\|next | date bounds |
| 2. Cash in | `salary` (manual), `startingCash` (non-fixed accounts) | `totalIn` | available cash |
| 3. Obligations | CC statement, debts in debt window, fixed in cycle | envelopes CC/DEBT/FIXED (full display amounts) | obligation |
| 4. Fixed reserve | accounts matching `/fixed/i` | `fundedAmount`, `shortfall` | reserve / shortfall |
| 5. Obligation cash | CC + DEBT + FIXED.shortfall | `obligationCash` | funded claim |
| 6. Leftover pot | `max(0, totalIn − obligationCash)` (± spendable cap) | available leftover | leftover |
| 7. Leftover split | goals ~25% → wallet ~5% → living; CC cap separate | leftover envelopes | leftover / planning-only |
| 8. Summary | envelopes + funding + totalIn | `claimedCash`, `fundedCash`, `cashShortfall` | funded / shortfall |
| 9. Settle | envelope + accountId | transaction + mark paid | ledger write |

## 2. Formulas

```
totalIn              = salary + startingCash
fixed.fundedAmount   = min(reserve, unpaidFixedTotal)
fixed.shortfall      = max(0, unpaidFixedTotal − reserve)
obligationCash       = CC + DEBT + fixed.shortfall
availableLeftover    = planningAhead
                       ? max(0, totalIn − obligationCash)
                       : min(max(0, totalIn − obligationCash), spendableCash)
claimedCash          = obligationCash + leftoverCashEnvelopes
fundedCash           = min(totalIn, claimedCash)
cashShortfall        = max(0, obligationCash − totalIn)
remaining (legacy)   = totalIn − claimedCash   # may be negative
remainingCash        = max(0, remaining)
```

CC_SPEND_CAP does **not** count toward claimed/funded cash.

## 3. Double-count / negative risk points

| Risk | Mitigation |
| --- | --- |
| Fixed reserve also in startingCash | Fixed-named accounts excluded from startingCash / spendable |
| CC statement + linked CREDIT_STATEMENT debt | Skip debt when `linkedAccountId` is a CC account |
| Following-payday dues in extended month-end window | `isDueOnFollowingPayday` excludes exact next payday |
| Settings salary + logged gaji income | Buffer path excludes salary-like txs from otherIncome |
| Manual leftover > leftover pot | `clampManualLeftoverCash` |
| Claimed obligations > totalIn | `fundedCash` capped; `cashShortfall` explicit |
| GOALS settle twice | `isEnvelopeAlreadySettled` before create |

## 4. Settle hardening (follow-up)

- Hard stop: `assertFundingCoversAmount` on debt / fixed / goals settle (pre-check + in-TX re-check).
- Settle amount = envelope pay amount via `resolveSettlePayAmount` — never claimed/allocated.
- FIXED cycle: `recordFixedCostPayment` uses `resolvePaydayTargetCycle` (Payday settle passes UI `target`; Fixed-costs page uses `current`).
- Integration: `npm run test:payday-settle` → DB `finora_payday_test` only.

## 5. Product decisions still open

1. **Prorata obligations when underfunded?** Deferred — policy, not a hardening bug. Full obligation amounts stay on envelopes; `fundedCash` / `cashShortfall` separate coverage.
