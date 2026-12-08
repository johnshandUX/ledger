import { describe, expect, it } from "vitest";
import CashflowPage from "./page";

describe("CashflowPage", () => {
  it("renders the Phase 1B Stage 2 effective-state experience", () => {
    const page = CashflowPage();
    expect(page.props.children.props.children[1].type.name).toBe("CashflowExperience");
  });
});
