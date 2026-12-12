import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { PageHeader } from "./PageHeader";

const utility = <Button type="button" variant="secondary" aria-label="Accounts settings" className="ledger-page-header__utility-action">
  <Icon name="settings" size="medium" aria-hidden="true" />
  <span className="ledger-page-header__utility-label">Settings</span>
</Button>;
const primary = <Button type="button">Make a payment</Button>;

const meta = {
  title: "Patterns/Page Header",
  component: PageHeader,
  tags: ["autodocs"],
  args: { identity: <h1>Accounts</h1> },
  parameters: { layout: "padded" },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TitleOnly: Story = {};
export const UtilityOnly: Story = { args: { utilityActions: utility } };
export const PrimaryOnly: Story = { args: { primaryActions: primary } };

export const Desktop: Story = {
  args: { utilityActions: utility, primaryActions: primary },
  decorators: [Story => <div style={{ width: "min(100%, 66rem)" }}><Story /></div>],
};

export const Tablet: Story = {
  args: {
    identity: <><h1>International operating and settlement accounts</h1><p>Manage your balances and recent activity.</p></>,
    utilityActions: utility,
    primaryActions: primary,
  },
  decorators: [Story => <div style={{ width: "min(100%, 36rem)" }}><Story /></div>],
};

export const MobileDark: Story = {
  args: Tablet.args,
  globals: { theme: "dark" },
  decorators: [Story => <div style={{ width: "min(100%, 18rem)" }}><Story /></div>],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = canvas.getByRole("heading");
    const settings = canvas.getByRole("button", { name: "Accounts settings" });
    const makePayment = canvas.getByRole("button", { name: "Make a payment" });
    const heading = title.getBoundingClientRect();
    const cog = settings.getBoundingClientRect();
    const button = makePayment.getBoundingClientRect();
    const header = canvas.getByRole("banner").getBoundingClientRect();

    await expect(cog.left).toBeGreaterThanOrEqual(heading.right);
    await expect(cog.width).toBeGreaterThanOrEqual(44);
    await expect(cog.height).toBeGreaterThanOrEqual(44);
    await expect(button.top).toBeGreaterThan(canvas.getByText("Manage your balances and recent activity.").getBoundingClientRect().bottom);
    await expect(button.width).toBeCloseTo(header.width, 0);
    await userEvent.tab();
    await expect(settings).toHaveFocus();
    await userEvent.tab();
    await expect(makePayment).toHaveFocus();
  },
};

export const MultipleActions: Story = {
  args: { utilityActions: utility, primaryActions: <>{primary}<Button variant="secondary" type="button">Create standing order</Button></> },
  decorators: MobileDark.decorators,
};
