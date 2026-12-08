import type { IsoDate, IsoDateTime } from "../domain/index.js";

export const DEMO_BUSINESS_TIMEZONE = "Europe/London" as const;

export type DemoFinancialValuationMode = "legacy-fixed" | "context-reference";
export type DemoGenerationConfig = Readonly<{
  historyStart: IsoDate;
  historyEnd: IsoDate;
  forecastEnd: IsoDate;
  calendarVersion: string;
  activityPolicyVersion: string;
}>;
export type DemoTemporalContext = Readonly<{
  referenceInstant: IsoDateTime;
  businessTimezone: typeof DEMO_BUSINESS_TIMEZONE;
  businessDate: IsoDate;
  seed: number;
  generatorVersion: string;
  financialValuation: Readonly<{
    mode: DemoFinancialValuationMode;
    instant: IsoDateTime;
    businessDate: IsoDate;
  }>;
  generationConfig: DemoGenerationConfig;
}>;
export type CreateDemoTemporalContextOptions = Readonly<{
  referenceInstant: Date | string;
  seed: number;
  generatorVersion: string;
  financialValuation: Readonly<{
    mode: DemoFinancialValuationMode;
    instant?: Date | string;
  }>;
  generationConfig: DemoGenerationConfig;
}>;
export type DemoActionTimestamp = Readonly<{
  instant: IsoDateTime;
  businessDate: IsoDate;
}>;

export function createDemoTemporalContext(options: CreateDemoTemporalContextOptions): DemoTemporalContext {
  const referenceInstant = canonicalInstant(options.referenceInstant, "referenceInstant");
  const businessDate = calendarDateInTimeZone(referenceInstant);
  const valuationInstant = options.financialValuation.mode === "context-reference"
    ? referenceInstant
    : canonicalInstant(options.financialValuation.instant, "financialValuation.instant");
  assertSeed(options.seed);
  assertNonEmpty(options.generatorVersion, "generatorVersion");
  validateGenerationConfig(options.generationConfig);
  const generationConfig = Object.freeze({ ...options.generationConfig });
  const financialValuation = Object.freeze({
    mode: options.financialValuation.mode,
    instant: valuationInstant,
    businessDate: calendarDateInTimeZone(valuationInstant),
  });
  return Object.freeze({
    referenceInstant,
    businessTimezone: DEMO_BUSINESS_TIMEZONE,
    businessDate,
    seed: options.seed,
    generatorVersion: options.generatorVersion,
    financialValuation,
    generationConfig,
  });
}

export function captureDemoActionTimestamp(now: Date | string): DemoActionTimestamp {
  const instant = canonicalInstant(now, "action timestamp");
  return Object.freeze({ instant, businessDate: calendarDateInTimeZone(instant) });
}

export function calendarDateInTimeZone(
  instant: Date | string,
  timezone: typeof DEMO_BUSINESS_TIMEZONE = DEMO_BUSINESS_TIMEZONE,
): IsoDate {
  const date = instant instanceof Date ? new Date(instant.getTime()) : new Date(instant);
  if (Number.isNaN(date.getTime())) throw new RangeError("A valid instant is required.");
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  if (!year || !month || !day) throw new RangeError("Unable to derive a business date.");
  return `${year}-${month}-${day}`;
}

function canonicalInstant(value: Date | string | undefined, field: string): IsoDateTime {
  if (value === undefined) throw new RangeError(`${field} is required.`);
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError(`${field} must be a valid instant.`);
  return date.toISOString();
}
function assertSeed(seed: number): void {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new RangeError("seed must be an unsigned 32-bit integer.");
}
function assertNonEmpty(value: string, field: string): void {
  if (value.trim().length === 0) throw new RangeError(`${field} is required.`);
}
function validateGenerationConfig(config: DemoGenerationConfig): void {
  assertIsoDate(config.historyStart, "generationConfig.historyStart");
  assertIsoDate(config.historyEnd, "generationConfig.historyEnd");
  assertIsoDate(config.forecastEnd, "generationConfig.forecastEnd");
  if (config.historyStart > config.historyEnd) throw new RangeError("generationConfig.historyStart must not follow historyEnd.");
  if (config.forecastEnd < config.historyEnd) throw new RangeError("generationConfig.forecastEnd must not precede historyEnd.");
  assertNonEmpty(config.calendarVersion, "generationConfig.calendarVersion");
  assertNonEmpty(config.activityPolicyVersion, "generationConfig.activityPolicyVersion");
}
function assertIsoDate(value: string, field: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError(`${field} must be an ISO date.`);
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new RangeError(`${field} must be a valid ISO date.`);
}
