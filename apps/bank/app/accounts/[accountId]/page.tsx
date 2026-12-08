import "../../accounts.css";
import { ProductShell } from "../../ProductShell";
import { AccountDetailsExperience } from "./AccountDetailsExperience";

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ accountId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { accountId } = await params;
  if (!caldermereDataset.accounts.some(account => account.id === accountId)) notFound();
  const resolvedSearchParams = searchParams ? await searchParams : {};
  return (
    <ProductShell activeRoute="accounts">
      <div className="page account-page">
        <AccountDetailsExperience accountId={accountId} initialSearchParams={resolvedSearchParams} />
      </div>
    </ProductShell>
  );
}
import { notFound } from "next/navigation";
import { caldermereDataset } from "@johnshandux/ledger-synthetic-finance";
