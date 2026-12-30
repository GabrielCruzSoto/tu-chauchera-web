/**
 * Pure patrimony calculation engine: account balances, net worth, and monthly cash rollover.
 *
 * Key invariant: savings and investment contributions are patrimonial transfers
 * (liquid cash decreases, savings/investment asset increases, net worth is unchanged)
 * and are NEVER double-counted as personal consumption expenses.
 */
import type {
  CreditCardAccount,
  CreditCardPurchase,
  FinancialAccount,
  FinancialAccountType,
  Installment,
  Obligation,
  PatrimonialTransfer,
  Period,
  UUID,
} from '@/shared/types/domain'
import { isP2PReceivable } from '@/features/obligations/utils/p2pRoles'
import { computeCreditCardDebtSummary } from '@/features/credit-cards/utils/creditCardDebt'

export function isLiquidAccount(type: FinancialAccountType): boolean {
  return type === 'BANK_CHECKING' || type === 'CASH'
}

export function isSavingsOrInvestmentAccount(type: FinancialAccountType): boolean {
  return type === 'SAVINGS' || type === 'INVESTMENT'
}

export interface AccountBalancesSummary {
  balancesByAccountId: Record<UUID, number>
  totalLiquidAssetsCents: number
  totalSavingsAndInvestmentsCents: number
  totalAssetsCents: number
}

/**
 * Computes current balance per active (non-archived) account by applying patrimonial transfers
 * (optionally up to and including `upToPeriod`).
 */
export function computeAccountBalances(
  accountsMap: Record<UUID, FinancialAccount>,
  transfersMap: Record<UUID, PatrimonialTransfer>,
  upToPeriod?: Period,
): AccountBalancesSummary {
  const balancesByAccountId: Record<UUID, number> = {}
  const activeAccounts = Object.values(accountsMap).filter(a => !a.isArchived)

  for (const acc of activeAccounts) {
    balancesByAccountId[acc.id] = acc.initialBalanceCents
  }

  for (const tr of Object.values(transfersMap)) {
    if (upToPeriod && tr.period > upToPeriod) continue
    if (tr.fromAccountId && tr.fromAccountId in balancesByAccountId) {
      balancesByAccountId[tr.fromAccountId] =
        (balancesByAccountId[tr.fromAccountId] ?? 0) - tr.amountCents
    }
    if (tr.toAccountId && tr.toAccountId in balancesByAccountId) {
      balancesByAccountId[tr.toAccountId] =
        (balancesByAccountId[tr.toAccountId] ?? 0) + tr.amountCents
    }
  }

  let totalLiquidAssetsCents = 0
  let totalSavingsAndInvestmentsCents = 0
  for (const acc of activeAccounts) {
    const balance = balancesByAccountId[acc.id] ?? 0
    if (isLiquidAccount(acc.type)) {
      totalLiquidAssetsCents += balance
    } else {
      totalSavingsAndInvestmentsCents += balance
    }
  }

  return {
    balancesByAccountId,
    totalLiquidAssetsCents,
    totalSavingsAndInvestmentsCents,
    totalAssetsCents: totalLiquidAssetsCents + totalSavingsAndInvestmentsCents,
  }
}

export interface NetWorthSources {
  accounts: Record<UUID, FinancialAccount>
  transfers: Record<UUID, PatrimonialTransfer>
  obligations: Record<UUID, Obligation>
  installments: Record<UUID, Installment>
  creditCardAccounts: Record<UUID, CreditCardAccount>
  creditCardPurchases: Record<UUID, CreditCardPurchase>
}

export interface NetWorthSummary extends AccountBalancesSummary {
  totalLiabilitiesCents: number
  netWorthCents: number
}

/**
 * Computes total personal liabilities (pending debt installments excluding P2P receivables
 * plus active unpaid national credit card balances).
 */
export function computeTotalLiabilities(
  obligationsMap: Record<UUID, Obligation>,
  installmentsMap: Record<UUID, Installment>,
  creditCardAccountsMap: Record<UUID, CreditCardAccount>,
  creditCardPurchasesMap: Record<UUID, CreditCardPurchase>,
): number {
  let totalLiabilitiesCents = 0

  for (const inst of Object.values(installmentsMap)) {
    if (inst.status !== 'PENDING') continue
    const obl = obligationsMap[inst.obligationId]
    if (!obl || obl.status === 'DELETED' || obl.status === 'RENEGOTIATED') continue
    const isPersonalDebt =
      obl.type === 'DEBT' ||
      (obl.type === 'P2P_DEBT' && !isP2PReceivable(obl.p2pMetadata?.role))
    if (isPersonalDebt) {
      totalLiabilitiesCents += inst.amountCents
    }
  }

  const purchasesList = Object.values(creditCardPurchasesMap)
  for (const cardAccount of Object.values(creditCardAccountsMap)) {
    const summary = computeCreditCardDebtSummary(cardAccount, purchasesList)
    totalLiabilitiesCents += summary.nationalActiveDebtCents
  }

  return totalLiabilitiesCents
}

export function computeNetWorth(sources: NetWorthSources): NetWorthSummary {
  const balances = computeAccountBalances(sources.accounts, sources.transfers)
  const totalLiabilitiesCents = computeTotalLiabilities(
    sources.obligations,
    sources.installments,
    sources.creditCardAccounts,
    sources.creditCardPurchases,
  )

  return {
    ...balances,
    totalLiabilitiesCents,
    netWorthCents: balances.totalAssetsCents - totalLiabilitiesCents,
  }
}

export interface MonthlyCashRolloverEntry {
  period: Period
  openingBalanceCents: number
  incomesCents: number
  personalOutflowsCents: number
  savingsAndInvestmentOutflowsCents: number
  savingsWithdrawalsCents: number
  netTransfersImpactCents: number
  closingBalanceCents: number
}

function getLiquidTransferDelta(
  tr: PatrimonialTransfer,
  accountsMap: Record<UUID, FinancialAccount>,
): { outflow: number; withdrawal: number } {
  const fromAcc = tr.fromAccountId ? accountsMap[tr.fromAccountId] : undefined
  const toAcc = tr.toAccountId ? accountsMap[tr.toAccountId] : undefined
  const fromIsLiquid = Boolean(fromAcc && !fromAcc.isArchived && isLiquidAccount(fromAcc.type))
  const toIsLiquid = Boolean(toAcc && !toAcc.isArchived && isLiquidAccount(toAcc.type))
  const fromIsSavings = Boolean(
    fromAcc && !fromAcc.isArchived && isSavingsOrInvestmentAccount(fromAcc.type),
  )
  const toIsSavings = Boolean(
    toAcc && !toAcc.isArchived && isSavingsOrInvestmentAccount(toAcc.type),
  )

  if (
    (fromIsLiquid && toIsSavings) ||
    ((fromIsLiquid || !fromAcc) &&
      !toIsLiquid &&
      (tr.type === 'SAVINGS_CONTRIBUTION' || tr.type === 'INVESTMENT_CONTRIBUTION'))
  ) {
    return { outflow: tr.amountCents, withdrawal: 0 }
  }

  if (
    (fromIsSavings && toIsLiquid) ||
    ((toIsLiquid || !toAcc) && !fromIsLiquid && tr.type === 'WITHDRAWAL')
  ) {
    return { outflow: 0, withdrawal: tr.amountCents }
  }

  return { outflow: 0, withdrawal: 0 }
}

/**
 * Computes monthly cash rollover across a contiguous list of periods:
 * Closing(m) = Opening(m) + Incomes(m) - PersonalOutflows(m) - SavingsTransfers(m) + Withdrawals(m)
 * Opening(m+1) = Closing(m)
 */
export function computeMonthlyCashRollover(
  periods: Period[],
  accountsMap: Record<UUID, FinancialAccount>,
  transfersMap: Record<UUID, PatrimonialTransfer>,
  periodIncomes: Record<Period, number>,
  periodPersonalOutflows: Record<Period, number>,
): MonthlyCashRolloverEntry[] {
  if (periods.length === 0) return []

  const firstPeriod = periods[0]!
  const transfers = Object.values(transfersMap)

  let runningBalance = Object.values(accountsMap)
    .filter(a => !a.isArchived && isLiquidAccount(a.type))
    .reduce((sum, a) => sum + a.initialBalanceCents, 0)

  // Apply net liquid effect of transfers prior to first visible period
  for (const tr of transfers) {
    if (tr.period < firstPeriod) {
      const { outflow, withdrawal } = getLiquidTransferDelta(tr, accountsMap)
      runningBalance += withdrawal - outflow
    }
  }

  const results: MonthlyCashRolloverEntry[] = []
  for (const period of periods) {
    let savingsAndInvestmentOutflowsCents = 0
    let savingsWithdrawalsCents = 0

    for (const tr of transfers) {
      if (tr.period !== period) continue
      const { outflow, withdrawal } = getLiquidTransferDelta(tr, accountsMap)
      savingsAndInvestmentOutflowsCents += outflow
      savingsWithdrawalsCents += withdrawal
    }

    const openingBalanceCents = runningBalance
    const incomesCents = periodIncomes[period] ?? 0
    const personalOutflowsCents = periodPersonalOutflows[period] ?? 0
    const netTransfersImpactCents = savingsWithdrawalsCents - savingsAndInvestmentOutflowsCents
    const closingBalanceCents =
      openingBalanceCents + incomesCents - personalOutflowsCents + netTransfersImpactCents

    results.push({
      period,
      openingBalanceCents,
      incomesCents,
      personalOutflowsCents,
      savingsAndInvestmentOutflowsCents,
      savingsWithdrawalsCents,
      netTransfersImpactCents,
      closingBalanceCents,
    })

    runningBalance = closingBalanceCents
  }

  return results
}
