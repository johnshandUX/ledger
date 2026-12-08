import type { Metadata } from "next";
import { ProductShell } from "../../ProductShell";
import { prototypeRecipientGroups } from "../../dev/payments-v2/prototype-recipient-groups";
import { PaymentsV2Entry } from "./PaymentsV2Entry";
import "../../accounts.css";
import "../../dev/payments-v2/prototype.css";

export const metadata: Metadata = { title: "New payment · Ledger Bank" };

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams?: Promise<{ sourceAccountId?: string | string[] }>;
}) {
  const sourceAccountIdValue = (await searchParams)?.sourceAccountId;
  const sourceAccountRequested = sourceAccountIdValue !== undefined;
  const requestedSourceAccountId = typeof sourceAccountIdValue === "string"
    ? sourceAccountIdValue
    : undefined;
  return <ProductShell activeRoute="payments"><PaymentsV2Entry
    requestedSourceAccountId={requestedSourceAccountId}
    sourceAccountRequested={sourceAccountRequested}
    recipientGroups={prototypeRecipientGroups}
  /></ProductShell>;
}
