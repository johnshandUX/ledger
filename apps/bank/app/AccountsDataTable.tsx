"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge, Input } from "@johnshandux/ledger-design-system";
import { createDataTableRowModel, DataTable, type DataTableColumn, type DataTableState } from "@johnshandux/ledger-design-system/data-table";
import { Icon } from "@johnshandux/ledger-design-system/icons";
import type { BankAccount } from "../src/finance/accounts";
import { formatAccountType } from "../src/presentation/accountDetail";
import { formatMinorCurrencyAmount } from "../src/presentation/money";
import { monitoredBalance } from "../src/state/workspace-settings";
import { useBankOrganisation } from "./BankOrganisationProvider";
import { useBankState, usePersonalSettings } from "./BankStateProvider";
import { MobileTableSortControls } from "./MobileTableSortControls";
import { useEffectiveAccounts, useEffectiveBalances } from "./useBankEffectiveState";

export const accountColumns: readonly DataTableColumn<BankAccount>[] = [
  {
    id: "account",
    label: "Account",
    header: "Account",
    cell: ({ row }) => (
      <div>
        <div className="acc-name"><Link className="ledger-link" href={`/accounts/${row.id}`}>{row.name}</Link></div>
      </div>
    ),
    sort: { value: row => row.name },
  },
  {
    id: "sortCode",
    label: "Sort code",
    header: "Sort code",
    nowrap: true,
    cell: ({ row }) => <span className="account-identifier">{row.sortCode ?? "—"}</span>,
  },
  {
    id: "accountNumber",
    label: "Account number",
    header: "Account number",
    nowrap: true,
    cell: ({ row }) => <span className="account-identifier">{row.accountNumber ?? "—"}</span>,
  },
  {
    id: "type",
    label: "Account type",
    header: "Type",
    cell: ({ row }) => formatAccountType(row.accountType),
    sort: { value: row => formatAccountType(row.accountType) },
  },
  {
    id: "currentBalance",
    label: "Current balance",
    header: "Current",
    align: "right",
    headerAlign: "right",
    numeric: true,
    nowrap: true,
    cell: ({ row }) => formatMinorCurrencyAmount(row.ledgerBalanceMinor, row.currency),
    sort: { value: row => row.ledgerBalanceMinor },
  },
  {
    id: "availableBalance",
    label: "Available balance",
    header: "Available",
    align: "right",
    headerAlign: "right",
    numeric: true,
    nowrap: true,
    cell: ({ row }) => formatMinorCurrencyAmount(row.availableBalanceMinor, row.currency),
    sort: { value: row => row.availableBalanceMinor },
  },
];

const accountPageSizeOptions = [10, 20, 50] as const;
const accountSortOptions = [
  { columnId: "account", label: "Account" },
  { columnId: "type", label: "Account type" },
  { columnId: "currentBalance", label: "Current balance" },
  { columnId: "availableBalance", label: "Available balance" },
] as const;

export function createAccountsPresentationRowModel(accounts: readonly BankAccount[], state: DataTableState) {
  return createDataTableRowModel({ rows: accounts, columns: accountColumns, state, pageSizeOptions: accountPageSizeOptions });
}

export function AccountsDataTable({ accounts }: { accounts?: readonly BankAccount[] }) {
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const { accountOrder } = usePersonalSettings();
  return <AccountsList key={JSON.stringify([activeOrganisationId, activeMembership.userId, accountOrder])} accounts={accounts} />;
}

function AccountsList({ accounts }: { accounts?: readonly BankAccount[] }) {
  const preferences = usePersonalSettings();
  const business = useBankState().settings?.business;
  const preferredBalance = preferences.accountBalance === "current" ? "currentBalance" : "availableBalance";
  const preferredSort = preferences.accountOrder === "default" || preferences.accountOrder === "source" ? undefined : {
    columnId: "account",
    direction: preferences.accountOrder === "account-descending" ? "descending" as const : "ascending" as const,
  };
  const effectiveAccountRecords = useEffectiveAccounts();
  const effectiveBalances = useEffectiveBalances();
  const effectiveAccounts = useMemo(() => {
    const sourceById = new Map((accounts ?? effectiveAccountRecords).map(account => [account.id, account]));
    const latestBalanceByAccountId = new Map<string, (typeof effectiveBalances)[number]>();

    effectiveBalances.forEach(balance => {
      const current = latestBalanceByAccountId.get(balance.accountId);
      if (!current || balance.asOf > current.asOf) latestBalanceByAccountId.set(balance.accountId, balance);
    });

    return effectiveAccountRecords.flatMap(account => {
      const source = sourceById.get(account.id);
      const balance = latestBalanceByAccountId.get(account.id);

      if (!source || !balance || (!preferences.showClosed && account.status === "closed")) return [];

      return [{
        ...source,
        ...account,
        ledgerBalanceMinor: balance.ledgerBalanceMinor,
        availableBalanceMinor: balance.availableBalanceMinor,
        balanceAsOf: balance.asOf,
      }];
    });
  }, [accounts, effectiveAccountRecords, effectiveBalances, preferences.showClosed]);
  const [state, setState] = useState<DataTableState>({ query: "", filters: {}, pageIndex: 0, pageSize: 20, sort: preferredSort });
  const [mobileState, setMobileState] = useState<DataTableState>({
    query: "",
    filters: {},
    pageIndex: 0,
    pageSize: Math.max(effectiveAccounts.length, 1),
    sort: preferredSort ?? (preferences.accountOrder === "default" ? { columnId: "account", direction: "ascending" } : undefined),
  });
  const rowModel = createAccountsPresentationRowModel(effectiveAccounts, mobileState);

  const desktopColumns = accountColumns.map(column => {
    if (column.id === preferredBalance) return {
      ...column,
      cell: ({ row }: { row: BankAccount }) => <strong>{formatMinorCurrencyAmount(
        preferredBalance === "currentBalance" ? row.ledgerBalanceMinor : row.availableBalanceMinor, row.currency,
      )}</strong>,
    };
    if (column.id === "account" && business) return {
      ...column,
      cell: ({ row }: { row: BankAccount }) => <>
        <div className="acc-name"><Link className="ledger-link" href={`/accounts/${row.id}`}>{row.name}</Link></div>
        {monitoredBalance(business, row, row.availableBalanceMinor).map(status => <div key={status}><Badge variant="warning">{status}</Badge></div>)}
      </>,
    };
    return column;
  });

  return (
    <>
      <div className="accounts-heading">
        <span>{effectiveAccounts.length} {effectiveAccounts.length === 1 ? "account" : "accounts"}</span>
      </div>
      <div className="accounts-table">
        <DataTable
          caption="Accounts and balances"
          rows={effectiveAccounts}
          columns={desktopColumns}
          getRowId={account => account.id}
          pageSizeOptions={accountPageSizeOptions}
          itemLabel={{ singular: "account", plural: "accounts" }}
          state={state}
          onStateChange={setState}
          emptyState={{ title: "No accounts to display" }}
        />
      </div>

      <div className="accounts-mobile">
        <div className="accounts-search">
          <Input
            label="Search accounts"
            visuallyHiddenLabel
            placeholder="Search accounts"
            type="search"
            value={mobileState.query}
            onChange={event => setMobileState({ ...mobileState, query: event.currentTarget.value, pageIndex: 0 })}
          />
        </div>
        <MobileTableSortControls invertDirectionIcon iconOnlyDirection label="Sort accounts by" options={accountSortOptions} state={mobileState} onStateChange={setMobileState} />
        <div className="accounts-mobile-count">
          {rowModel.filteredRows.length} {rowModel.filteredRows.length === 1 ? "account" : "accounts"}
        </div>
        {rowModel.sortedRows.map(account => (
          <article key={account.id} className="acc-card-shell">
            <Link className="acc-card" href={`/accounts/${account.id}`}>
              <div className="acc-card-header">
                <div className="acc-card-identity">
                  <div className="acc-name">{account.name}</div>
                  <div className="acc-identifiers">
                    <span>{account.sortCode ?? "—"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{account.accountNumber ?? "—"}</span>
                  </div>
                  {account.status !== "active" && (
                    <Badge variant={account.status === "restricted" ? "warning" : "neutral"}>
                      {account.status === "restricted" ? "Restricted" : "Closed"}
                    </Badge>
                  )}
                </div>
                <Icon name="chevron-right" size="medium" className="acc-card-chevron" aria-hidden="true" />
              </div>
              <div className="acc-card-balance">
                <strong className="financial-value">{formatMinorCurrencyAmount(preferredBalance === "currentBalance" ? account.ledgerBalanceMinor : account.availableBalanceMinor, account.currency)}</strong>
                <span>{preferredBalance === "currentBalance" ? "Current balance" : "Available balance"}</span>
              </div>
              {monitoredBalance(business, account, account.availableBalanceMinor).map(status => <div key={status}><Badge variant="warning">{status}</Badge></div>)}
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}
