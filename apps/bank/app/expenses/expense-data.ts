import {
  getCardLimitUtilisation,
  getExpenseCardById,
  getExpenseCards,
  getExpenseOrganisationSummary,
  getExpenseTeamsWithSummaries,
  getRecentExpenseTransactions,
  getRecentTeamTransactions,
  getTeamSpendingByCardholder,
  type ExpenseReportingPeriod,
  type FinanceDataset,
} from "@johnshandux/ledger-synthetic-finance";

export function createExpenseReportingPeriod(dataset: FinanceDataset, businessDate: string): ExpenseReportingPeriod {
  const [year, month] = businessDate.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
  return { businessId: dataset.businesses[0]!.id, from: `${businessDate.slice(0, 7)}-01`, to: `${businessDate.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`, currency: "GBP" };
}

export function getExpensesOverviewModel(dataset: FinanceDataset, period: ExpenseReportingPeriod) {
  return {
    summary: getExpenseOrganisationSummary(dataset, period),
    teams: getExpenseTeamsWithSummaries(dataset, period),
    recentTransactions: getRecentExpenseTransactions(dataset, 8, {
      businessId: period.businessId,
      period,
    }),
  };
}

export function getExpenseTeamModel(dataset: FinanceDataset, period: ExpenseReportingPeriod, teamId: string) {
  const team = dataset.expenseTeams.find(
    (candidate) => candidate.id === teamId && candidate.businessId === period.businessId,
  );
  if (!team) return undefined;

  const summary = getExpenseTeamsWithSummaries(dataset, period)
    .find((candidate) => candidate.team.id === team.id)!;
  const cards = getExpenseCards(dataset, {
    businessId: period.businessId,
    spendingTeamId: team.id,
  }).map((card) => ({
    ...getExpenseCardById(dataset, period.businessId, card.id)!,
    utilisation: getCardLimitUtilisation(dataset, card.id, period),
  }));
  const spendingByCardholder = getTeamSpendingByCardholder(dataset, team.id, period);
  const relevantCardholderIds = new Set([
    ...cards.map(({ card }) => card.cardholderId),
    ...spendingByCardholder.map(({ cardholder }) => cardholder.id),
  ]);
  const cardholders = [...relevantCardholderIds].map((cardholderId) => {
    const spending = spendingByCardholder.find(({ cardholder }) => cardholder.id === cardholderId);
    const cardholder = spending?.cardholder ?? dataset.expenseCardholders.find(({ id }) => id === cardholderId)!;
    return {
      cardholder,
      primaryTeam: dataset.expenseTeams.find(({ id }) => id === cardholder.primaryTeamId)!,
      attributedCards: cards.filter(({ card }) => card.cardholderId === cardholderId),
      settledSpendingMinor: spending?.settledSpendingMinor ?? 0,
      pendingSpendingMinor: spending?.pendingSpendingMinor ?? 0,
    };
  }).sort((left, right) => right.settledSpendingMinor - left.settledSpendingMinor || left.cardholder.displayName.localeCompare(right.cardholder.displayName));
  const recentTransactions = getRecentTeamTransactions(
    dataset, period.businessId, team.id, 10,
  ).map((transaction) => ({
    transaction,
    cardholder: dataset.expenseCardholders.find(({ id }) => id === transaction.cardholderId)!,
    merchant: dataset.merchants.find(({ id }) => id === transaction.merchantId)!,
  }));

  return { team, summary, cards, cardholders, recentTransactions };
}
