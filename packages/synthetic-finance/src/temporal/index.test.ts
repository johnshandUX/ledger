import { describe, expect, it } from "vitest";
import {
  DEMO_BUSINESS_TIMEZONE,
  calendarDateInTimeZone,
  captureDemoActionTimestamp,
  createDemoTemporalContext,
  type CreateDemoTemporalContextOptions,
} from "./index.js";

const base = (referenceInstant: string): CreateDemoTemporalContextOptions => ({
  referenceInstant,
  seed: 1042,
  generatorVersion: "caldermere-legacy-v1",
  financialValuation: { mode: "legacy-fixed", instant: "2026-10-07T09:00:00Z" },
  generationConfig: {
    historyStart: "2026-07-09",
    historyEnd: "2026-10-07",
    forecastEnd: "2026-11-06",
    calendarVersion: "legacy-calendar-v1",
    activityPolicyVersion: "caldermere-legacy-v1",
  },
});

describe("DemoTemporalContext", () => {
  it("serialises one immutable application reference separately from legacy valuation", () => {
    const context = createDemoTemporalContext(base("2027-01-15T12:34:56Z"));
    expect(context).toEqual({
      referenceInstant: "2027-01-15T12:34:56.000Z",
      businessTimezone: DEMO_BUSINESS_TIMEZONE,
      businessDate: "2027-01-15",
      seed: 1042,
      generatorVersion: "caldermere-legacy-v1",
      financialValuation: { mode: "legacy-fixed", instant: "2026-10-07T09:00:00.000Z", businessDate: "2026-10-07" },
      generationConfig: base("2027-01-15T12:34:56Z").generationConfig,
    });
    expect(Object.isFrozen(context)).toBe(true);
    expect(Object.isFrozen(context.financialValuation)).toBe(true);
    expect(Object.isFrozen(context.generationConfig)).toBe(true);
    expect(JSON.parse(JSON.stringify(context))).toEqual(context);
  });

  it.each([
    ["2026-01-01T00:00:00Z", "2026-01-01"],
    ["2026-06-30T22:59:59Z", "2026-06-30"],
    ["2026-06-30T23:00:00Z", "2026-07-01"],
    ["2026-12-31T23:59:59Z", "2026-12-31"],
    ["2028-02-29T12:00:00Z", "2028-02-29"],
    ["2027-03-28T00:59:59Z", "2027-03-28"],
    ["2027-03-28T01:00:00Z", "2027-03-28"],
    ["2027-10-31T00:59:59Z", "2027-10-31"],
    ["2027-10-31T01:00:00Z", "2027-10-31"],
  ])("derives the London business date for %s", (instant, expected) => {
    expect(calendarDateInTimeZone(instant)).toBe(expected);
  });

  it("uses the application reference as valuation in context-reference mode", () => {
    const context = createDemoTemporalContext({ ...base("2027-07-01T00:30:00Z"), financialValuation: { mode: "context-reference" } });
    expect(context.financialValuation).toEqual({ mode: "context-reference", instant: "2027-07-01T00:30:00.000Z", businessDate: "2027-07-01" });
  });

  it("rejects invalid instants, seeds and generation ranges", () => {
    expect(() => createDemoTemporalContext(base("invalid"))).toThrow(/referenceInstant/);
    expect(() => createDemoTemporalContext({ ...base("2027-01-01T00:00:00Z"), seed: -1 })).toThrow(/seed/);
    expect(() => createDemoTemporalContext({
      ...base("2027-01-01T00:00:00Z"),
      generationConfig: { ...base("2027-01-01T00:00:00Z").generationConfig, historyStart: "2026-10-08" },
    })).toThrow(/historyStart/);
  });

  it("captures one action instant and its London business date", () => {
    expect(captureDemoActionTimestamp("2026-06-30T23:30:00Z")).toEqual({ instant: "2026-06-30T23:30:00.000Z", businessDate: "2026-07-01" });
  });
});
