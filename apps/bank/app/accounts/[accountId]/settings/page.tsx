import { notFound } from "next/navigation";
import { caldermereDataset } from "@johnshandux/ledger-synthetic-finance";
import { AccountSettings } from "../../../workspace-settings/AccountsSettings";

export const metadata = { title: "Account settings · Ledger Bank" };

export default async function Page({ params }: { params: Promise<{ accountId: string }> }) {
  const { accountId } = await params;
  if (!caldermereDataset.accounts.some(account => account.id === accountId)) notFound();
  return <AccountSettings accountId={accountId} />;
}
