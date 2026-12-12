import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./PageHeader";

describe("PageHeader", () => {
  it("renders only the identity when both action groups are omitted", () => {
    const html = renderToStaticMarkup(<PageHeader identity={<h1>Expenses</h1>} />);
    expect(html).toContain("<h1>Expenses</h1>");
    expect(html).not.toContain("ledger-page-header__utilities");
    expect(html).not.toContain("ledger-page-header__primary");
  });

  it("places utility actions before primary actions in reading and focus order", () => {
    const html = renderToStaticMarkup(<PageHeader identity={<h1>Accounts</h1>}
      utilityActions={<a href="/accounts/settings">Account settings</a>}
      primaryActions={<a href="/payments/new">Make a payment</a>} />);
    expect(html).toMatch(/<h1>Accounts<\/h1>.*ledger-page-header__utilities.*Account settings.*ledger-page-header__primary.*Make a payment/);
  });
});
