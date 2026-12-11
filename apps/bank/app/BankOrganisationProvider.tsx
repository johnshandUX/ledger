"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  Business,
  BusinessId,
} from "@johnshandux/ledger-synthetic-finance";
import { BANK_BUSINESS_ID } from "../src/finance/environment";
import {
  getBankOrganisationAccess,
  getBankOrganisationsForUser,
  type BankOrganisationAccess,
  type BankOrganisationMembership,
} from "../src/finance/organisations";
import { BANK_DEMO_USER_ID } from "../src/finance/users";

type BankOrganisationContextValue = Readonly<{
  activeOrganisationId: BusinessId;
  activeOrganisation: Business;
  activeMembership: BankOrganisationMembership;
  availableOrganisations: readonly BankOrganisationAccess[];
  switchActiveOrganisation: (organisationId: BusinessId) => void;
  getActiveOrganisationAccess: () => BankOrganisationAccess;
}>;

const BankOrganisationContext = createContext<
  BankOrganisationContextValue | undefined
>(undefined);

type BankOrganisationProviderProps = Readonly<{
  children: ReactNode;
  initialOrganisationId?: BusinessId;
}>;

export function BankOrganisationProvider({
  children,
  initialOrganisationId = BANK_BUSINESS_ID,
}: BankOrganisationProviderProps) {
  const availableOrganisations = useMemo(
    () => getBankOrganisationsForUser(BANK_DEMO_USER_ID),
    [],
  );
  const [activeAccess, setActiveAccess] = useState(() => {
    const access = getBankOrganisationAccess(initialOrganisationId, BANK_DEMO_USER_ID);
    if (!access) throw new Error("The active Ledger Bank organisation is unavailable.");
    return access;
  });
  const selectedAccess = useRef(activeAccess);
  const getActiveOrganisationAccess = useCallback(() => selectedAccess.current, []);

  const switchActiveOrganisation = useCallback(
    (organisationId: BusinessId) => {
      const access = availableOrganisations.find(({ business }) => business.id === organisationId);
      if (!access || access === selectedAccess.current) return;
      selectedAccess.current = access;
      setActiveAccess(access);
    },
    [availableOrganisations],
  );

  const value = useMemo<BankOrganisationContextValue>(
    () => ({
      activeOrganisationId: activeAccess.business.id,
      activeOrganisation: activeAccess.business,
      activeMembership: activeAccess.membership,
      availableOrganisations,
      switchActiveOrganisation,
      getActiveOrganisationAccess,
    }),
    [
      activeAccess,
      availableOrganisations,
      getActiveOrganisationAccess,
      switchActiveOrganisation,
    ],
  );

  return (
    <BankOrganisationContext value={value}>
      {children}
    </BankOrganisationContext>
  );
}

export function useBankOrganisation(): BankOrganisationContextValue {
  const context = useContext(BankOrganisationContext);
  if (!context) {
    throw new Error(
      "useBankOrganisation must be used within BankOrganisationProvider.",
    );
  }
  return context;
}
