import { describe, expect, expectTypeOf, it } from "vitest";

import {
  CALDERMERE_AS_OF,
  CALDERMERE_DEFAULT_SEED,
  additionalAccessCatalogue,
  createCaldermereDataset,
  createFinanceQueryContext,
  createDemoTemporalContext,
  createCaldermereScenario,
  createCaldermereCanonicalPilot,
  createCaldermereBoundedSnapshot,
  getAccounts,
  getExpenseOrganisationSummary,
  getAdditionalAccessById,
  getFinancialSnapshot,
  getRoles,
  financeScenarios,
  caldermereDataset,
  validateFinanceDataset,
  validateCanonicalPilot,
  validateCaldermereBoundedSnapshot,
  type Account,
  type FinanceDataset,
  type ExpenseCard,
  type DemoTemporalContext,
  type CaldermereBoundedSnapshot,
  type Invoice,
  type Payment,
} from "./index.js";

describe("package root", () => {
  it("exports the public validator", () => {
    expect(validateFinanceDataset).toBeTypeOf("function");
  });

  it("exports the canonical Caldermere dataset", () => {
    expect(CALDERMERE_AS_OF).toBe("2026-10-07T09:00:00Z");
    expect(caldermereDataset.businesses[0]?.name).toBe(
      "Caldermere Ltd",
    );
  });

  it("exports selectors and calculations", () => {
    expect(getAccounts).toBeTypeOf("function");
    expect(getExpenseOrganisationSummary).toBeTypeOf("function");
    expect(getFinancialSnapshot).toBeTypeOf("function");
    expect(getRoles).toBeTypeOf("function");
    expect(getAdditionalAccessById("developer")).toEqual(
      additionalAccessCatalogue[0],
    );
  });

  it("exports the enriched Caldermere factory", () => {
    expect(CALDERMERE_DEFAULT_SEED).toBe(1042);
    expect(createCaldermereDataset).toBeTypeOf("function");
  });

  it("exports the Caldermere scenario surface", () => {
    expect(createCaldermereScenario).toBeTypeOf("function");
    expect(financeScenarios).toHaveLength(6);
  });

  it("exports the read-only finance query context", () => {
    expect(createFinanceQueryContext).toBeTypeOf("function");
  });

  it("exports the server-safe temporal contract", () => {
    expect(createDemoTemporalContext).toBeTypeOf("function");
    expectTypeOf<DemoTemporalContext>().toBeObject();
  });

  it("exports the isolated canonical pilot surface", () => {
    expect(createCaldermereCanonicalPilot).toBeTypeOf("function");
    expect(validateCanonicalPilot).toBeTypeOf("function");
  });

  it("exports the bounded full-estate snapshot surface", () => {
    expect(createCaldermereBoundedSnapshot).toBeTypeOf("function");
    expect(validateCaldermereBoundedSnapshot).toBeTypeOf("function");
    expectTypeOf<CaldermereBoundedSnapshot>().toBeObject();
  });

  it("exports the primary public contracts", () => {
    expectTypeOf<Account>().toBeObject();
    expectTypeOf<Payment>().toBeObject();
    expectTypeOf<Invoice>().toBeObject();
    expectTypeOf<FinanceDataset>().toBeObject();
    expectTypeOf<ExpenseCard>().toBeObject();
  });
});
