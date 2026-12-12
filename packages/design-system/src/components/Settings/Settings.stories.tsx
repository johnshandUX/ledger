import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { Checkbox } from "../Checkbox/Checkbox";
import { Select } from "../Select/Select";
import { SettingsEmptyState, SettingsPage, SettingsRow, SettingsSection } from "./Settings";
import "./Settings.css";

const meta = {
  title: "Patterns/Settings",
  component: SettingsPage,
  parameters: { layout: "padded" },
} satisfies Meta<typeof SettingsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Workspace: Story = {
  args: {
    title: "Workspace settings",
    description: "Choose how information appears in this workspace.",
    back: <a className="ledger-link" href="#workspace">Back to workspace</a>,
    children: <>
      <SettingsSection title="Display preferences" guidance="These preferences only affect your own view.">
        <SettingsRow label="Visibility" description="Choose which records appear in the list.">
          <Checkbox label="Show inactive records" defaultChecked />
        </SettingsRow>
        <SettingsRow label="Ordering"><Select label="Default ordering" defaultValue="name"
          options={[{ label: "Name", value: "name" }, { label: "Most recent", value: "recent" }]} /></SettingsRow>
      </SettingsSection>
      <SettingsSection title="Organisation" guidance="Changes apply to your business.">
        <SettingsRow label="Record details"><a className="ledger-link" href="#details">Edit record details</a></SettingsRow>
        <SettingsRow label="Connected reports"><a className="ledger-link" href="#reports">Go to Connected reporting</a></SettingsRow>
      </SettingsSection>
    </>,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "Workspace settings" })).toBeVisible();
    const control = canvas.getByRole("checkbox", { name: "Show inactive records" });
    await userEvent.click(control);
    await expect(control).not.toBeChecked();
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Default ordering" }), "recent");
  },
};

export const IndividualObject: Story = {
  args: {
    title: "Record settings",
    description: "Manage the preferences for this record.",
    back: <a className="ledger-link" href="#record">Back to record</a>,
    context: <p>Business record · •••• 1042</p>,
    children: <SettingsSection title="Record details" guidance="Changes apply to your business.">
      <SettingsRow label="Record identifier">•••• 1042</SettingsRow>
      <SettingsRow label="Default visibility" description="Administration access is needed to change this setting.">
        <Checkbox label="Visible to the business" disabled checked readOnly />
      </SettingsRow>
    </SettingsSection>,
  },
};

export const NarrowDark: Story = {
  args: Workspace.args,
  globals: { theme: "dark" },
  decorators: [Story => <div style={{ maxWidth: "23rem" }}><Story /></div>],
};

export const Empty: Story = {
  args: { ...Workspace.args, children: <SettingsEmptyState /> },
};
