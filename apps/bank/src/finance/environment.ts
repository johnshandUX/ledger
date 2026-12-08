import {
  addIsoDays,
  addIsoMonths,
  calendarDateInTimeZone,
  createDemoTemporalContext,
  createCaldermereScenario,
  CALDERMERE_AS_OF,
  CALDERMERE_DEFAULT_SEED,
  type DemoTemporalContext,
} from "@johnshandux/ledger-synthetic-finance";

export const BANK_FINANCE_AS_OF = CALDERMERE_AS_OF;

export const bankFinanceEnvironment = createCaldermereScenario({
  scenario: "normal-trading",
});

export const BANK_BUSINESS_ID = bankFinanceEnvironment.businesses[0]!.id;
export const BANK_BUSINESS_NAME = bankFinanceEnvironment.businesses[0]!.name;

export const BANK_TEMPORAL_GENERATOR_VERSION = "caldermere-legacy-v1";
export const BANK_SNAPSHOT_GENERATOR_VERSION = "caldermere-bounded-snapshot-v1";

export function createBankDemoTemporalContext(
  referenceInstant: Date | string,
): DemoTemporalContext {
  const businessDate = calendarDateInTimeZone(referenceInstant);
  return createDemoTemporalContext({
    referenceInstant,
    seed: CALDERMERE_DEFAULT_SEED,
    generatorVersion: BANK_SNAPSHOT_GENERATOR_VERSION,
    financialValuation: {
      mode: "context-reference",
    },
    generationConfig: {
      historyStart: addIsoDays(addIsoMonths(businessDate, -12), 1),
      historyEnd: businessDate,
      forecastEnd: addIsoDays(businessDate, 90),
      calendarVersion: "england-wales-2019-2037-v1",
      activityPolicyVersion: "bounded-v1",
    },
  });
}

/** Fixed fallback for isolated component tests. Production always injects request-time context. */
export const bankLegacyTestTemporalContext = createDemoTemporalContext({
  referenceInstant: CALDERMERE_AS_OF,
  seed: CALDERMERE_DEFAULT_SEED,
  generatorVersion: BANK_TEMPORAL_GENERATOR_VERSION,
  financialValuation: { mode: "legacy-fixed", instant: CALDERMERE_AS_OF },
  generationConfig: { historyStart: "2026-07-09", historyEnd: "2026-10-07", forecastEnd: "2026-11-06", calendarVersion: "legacy-calendar-v1", activityPolicyVersion: BANK_TEMPORAL_GENERATOR_VERSION },
});
