"use client";

import { useDemoTemporalContext } from "../../BankStateProvider";
import { PaymentsV2Prototype } from "./PaymentsV2Prototype";
import type {
  PrototypeAccount,
  PrototypeRecipient,
  PrototypeRecipientGroup,
} from "./prototype-model";

export function TemporalPaymentsV2Prototype({
  accounts,
  recipients,
  recipientGroups,
}: Readonly<{
  accounts: readonly PrototypeAccount[];
  recipients: readonly PrototypeRecipient[];
  recipientGroups: readonly PrototypeRecipientGroup[];
}>) {
  const { businessDate } = useDemoTemporalContext();
  return (
    <PaymentsV2Prototype
      accounts={accounts}
      recipients={recipients}
      recipientGroups={recipientGroups}
      referenceDate={businessDate}
    />
  );
}
