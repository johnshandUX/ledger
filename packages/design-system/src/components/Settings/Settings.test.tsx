import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SettingsEmptyState, SettingsPage, SettingsRow, SettingsSection } from "./Settings";

describe("Settings pattern", () => {
  it("renders labelled groups and a contextual return link in a server render", () => {
    const html = renderToStaticMarkup(<SettingsPage title="Record settings" description="Manage this record."
      back={<a href="/records/1">Back to record</a>}>
      <SettingsSection title="Details" guidance="Changes apply to your business.">
        <SettingsRow label="Identifier" description="The masked identifier.">•••• 1042</SettingsRow>
      </SettingsSection>
    </SettingsPage>);
    expect(html).toContain("<h1>Record settings</h1>");
    expect(html).toContain('href="/records/1"');
    expect(html).toMatch(/role="group" aria-labelledby="([^"]+)" aria-describedby="\1-hint"/);
  });

  it("renders the approved empty state", () => {
    const html = renderToStaticMarkup(<SettingsEmptyState />);
    expect(html).toContain("No settings available");
    expect(html).toContain("There are currently no settings available for this workspace.");
  });
});
