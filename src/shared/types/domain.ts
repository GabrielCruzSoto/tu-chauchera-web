/**
 * Core domain types for Tu Chauchera.
 *
 * All money values use the Money branded type in integer CLP pesos
 * (misnomer *Cents kept for schema compatibility — never multiply or divide by 100).
 * All dates are ISO 8601 strings (YYYY-MM-DD).
 * All periods are YYYY-MM strings.
 */
import type { Money } from './money'
import type { UserPreferences } from './settings'
export type { Money }

// ─── Identifiers ────────────────────────────────────────────────────────────

export type UUID = string
export type ISODate = string // "YYYY-MM-DD"
export type Period = string // "YYYY-MM"

// ─── Category ───────────────────────────────────────────────────────────────

export interface Category {
  id: UUID
  name: string // e.g., "Banco", "Servicios Básicos", "Suscripciones"
  color: string // Tailwind color class or hex
  createdAt: ISODate
  updatedAt: ISODate
}

export interface CreateCategoryDTO {
  name: string
  color: string
}

// ─── Obligation ─────────────────────────────────────────────────────────────

export type ObligationStatus = 'PENDING' | 'PAID' | 'RENEGOTIATED' | 'DELETED'
export type ObligationType = 'EXPENSE' | 'DEBT' | 'P2P_DEBT'

export type P2PRole =
  | 'LENT_MY_CARD' // User lent credit card to third party (third party owes user)
  | 'USED_THEIR_CARD' // User used someone else's credit card (user owes third party)
  | 'DIRECT_LOAN_GIVEN' // User loaned cash/money to third party
  | 'DIRECT_LOAN_TAKEN' // User received cash loan from third party

export type MaintenanceSplitMode = 'FULL' | 'SPLIT_50_50' | 'CUSTOM_AMOUNT'
export type CommissionMode = 'SPREAD_ACROSS_INSTALLMENTS' | 'FIRST_INSTALLMENT_ONLY'

export interface CardFeeSurcharge {
  includeMaintenanceFee: boolean
  maintenanceFeeAmountCents?: Money | undefined // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  maintenanceSplitMode?: MaintenanceSplitMode | undefined
  customMaintenanceCents?: Money | undefined // in integer CLP pesos (misnomer *Cents kept for schema compatibility)

  includeOneTimeCommission: boolean
  totalCommissionCents?: Money | undefined // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  commissionCollectionMode?: CommissionMode | undefined
}

export interface ThirdPartyContact {
  id: UUID
  name: string
  relationship?: string | undefined
  notes?: string | undefined
  createdAt: ISODate
  updatedAt: ISODate
}

export interface CreateThirdPartyContactDTO {
  name: string
  relationship?: string | undefined
  notes?: string | undefined
}

export type P2PInstallmentScheduleMode = 'FIXED' | 'VARIABLE'

export interface P2PMetadata {
  role: P2PRole
  thirdPartyContactId?: UUID | undefined
  thirdPartyName: string
  cardIssuer?: string | undefined
  productDescription: string
  baseInstallmentAmountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  principalAmountCents?: Money | undefined
  interestAmountCents?: Money | undefined
  installmentScheduleMode?: P2PInstallmentScheduleMode | undefined
  customInstallmentAmountsCents?: Money[] | undefined
  surcharges?: CardFeeSurcharge | undefined
  totalMonthlyChargeCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  linkedPaymentDueDay?: number | undefined
}

export type DueRuleShift = 'NONE' | 'NEXT_BUSINESS' | 'PREV_BUSINESS'

export type DueRule =
  | { kind: 'FIXED_DAY'; day: number; shift?: DueRuleShift | undefined }
  | { kind: 'LAST_BUSINESS_DAY' }

export interface Obligation {
  id: UUID
  type?: ObligationType | undefined
  categoryId: UUID
  subcategory: string // e.g., "Banco Estado - Crédito Hipotecario" or person name
  detail: string // Free-text description
  totalAmountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  totalInstallments: number // 1–600
  currentInstallment: number // 1 ≤ current ≤ total (the first installment number)
  installmentAmountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  isRecurringIndefinite?: boolean | undefined
  p2pMetadata?: P2PMetadata | undefined
  startDate: ISODate // When the first installment is due
  dueDay: number // Day of month (1–31); clamped to month length at display
  dueRule?: DueRule | undefined
  annualRatePercentage?: number | undefined // Optional annual interest rate / CAE (e.g. 18.5)
  status: ObligationStatus
  createdAt: ISODate
  updatedAt: ISODate
  renegotiatedFromId?: UUID | undefined // Links to the original obligation when RENEGOTIATED
}

export interface CreateObligationDTO {
  type?: ObligationType | undefined
  categoryId: UUID
  subcategory: string
  detail: string
  totalAmountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  totalInstallments: number
  currentInstallment: number
  installmentAmountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  isRecurringIndefinite?: boolean | undefined
  p2pMetadata?: P2PMetadata | undefined
  startDate: ISODate
  dueDay: number
  dueRule?: DueRule | undefined
  annualRatePercentage?: number | undefined
}

// ─── Installment ─────────────────────────────────────────────────────────────

export type InstallmentStatus = 'PENDING' | 'PAID' | 'RENEGOTIATED' | 'DELETED'

/**
 * Eagerly-generated installment record.
 * All N installments are created upfront when an Obligation is added.
 */
export interface Installment {
  id: UUID
  obligationId: UUID
  installmentNumber: number // 1-based; matches obligation.currentInstallment + offset
  dueDate: ISODate // Computed from startDate + offset; dueDay clamped to month
  amountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  status: InstallmentStatus
  paidDate?: ISODate | undefined // Required when status = PAID; drives period assignment
  period?: Period | undefined // YYYY-MM extracted from paidDate; used for reconciliation
  notes?: string | undefined
  originalDueDate?: ISODate | undefined
  isOverdueRollover?: boolean | undefined
}

// ─── Income ──────────────────────────────────────────────────────────────────

export type IncomeType = 'FIXED' | 'VARIABLE'
export type IncomeStatus = 'REAL' | 'ESTIMATED'

export interface Income {
  id: UUID
  description: string
  amountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  type: IncomeType
  status?: IncomeStatus | undefined // 'REAL' (default) or 'ESTIMATED'
  period: Period // "YYYY-MM" — the month this income applies to
  receivedDate?: ISODate | undefined
  categoryId?: UUID | undefined
  payRule?: DueRule | undefined // Optional schedule rule (e.g. LAST_BUSINESS_DAY)
  createdAt: ISODate
}

export interface CreateIncomeDTO {
  description: string
  amountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  type: IncomeType
  status?: IncomeStatus | undefined
  period: Period
  receivedDate?: ISODate
  categoryId?: UUID
  payRule?: DueRule | undefined
}

// ─── Sync Metadata ───────────────────────────────────────────────────────────

export type DataDomain =
  | 'obligations'
  | 'incomes'
  | 'categories'
  | 'settings'
  | 'credit_cards'
  | 'preferences'
  | 'accounts'

/**
 * Domains managed by SyncService (excludes 'settings', which holds the master
 * password sentinel written exclusively by authSlice.setupMasterPassword).
 */
export type SyncableDomain = Exclude<DataDomain, 'settings'>

export type SyncStatus = 'SYNCED' | 'SYNCING' | 'PENDING' | 'ERROR' | 'OFFLINE'

/**
 * Unencrypted metadata stored in meta.json on Drive.
 * Contains only sync timestamps and file IDs — no financial data.
 */
export interface SyncMeta {
  version: number
  lastSyncedAt: ISODate
  driveFileIds: Partial<Record<DataDomain, string>>
  pendingChanges: boolean
  schemaVersion: string // e.g., "v1.1.0" — for future migrations
}

// ─── Drive Storage Shape ──────────────────────────────────────────────────────

/**
 * The decrypted JSON structure stored in obligations.enc.
 * Contains both Obligation records and all their Installments.
 */
export interface ObligationsStore {
  obligations: Record<UUID, Obligation>
  installments: Record<UUID, Installment>
  contacts?: Record<UUID, ThirdPartyContact> | undefined
  schemaVersion?: string | undefined
}

/** The decrypted JSON structure stored in incomes.enc. */
export interface IncomesStore {
  incomes: Record<UUID, Income>
  schemaVersion?: string | undefined
}

/** The decrypted JSON structure stored in categories.enc. */
export interface CategoriesStore {
  categories: Record<UUID, Category>
  schemaVersion?: string | undefined
}

/**
 * The decrypted JSON structure stored in settings.enc.
 * Contains the password sentinel (encrypted magic value for password verification).
 * NEVER queued in SyncService — written exclusively during master password setup.
 */
export interface SettingsStore {
  passwordSentinel: string // Base64-encoded ArrayBuffer from createPasswordSentinel()
  schemaVersion?: string | undefined
  createdAt: ISODate
}

/**
 * The decrypted JSON structure stored in preferences.enc.
 * Separated from settings.enc to protect the master password sentinel.
 */
export interface PreferencesStore {
  preferences: UserPreferences
  schemaVersion?: string | undefined
}

// ─── Credit Cards & Third-Party Receivables ──────────────────────────────────

export type PlasticType = 'TITULAR' | 'ADICIONAL'

export interface CreditCardPlastic {
  id: UUID
  accountId: UUID
  holderName: string // e.g., "Gabriel Cruz", "Laura Soto"
  lastFourDigits: string // e.g., "1234"
  type: PlasticType
  createdAt: ISODate
  updatedAt: ISODate
}

export interface CreditCardAccount {
  id: UUID
  institution: string // e.g., "Banco Santander", "Banco de Chile"
  accountName: string // e.g., "Visa Signature", "Mastercard Black"
  creditLimitCents: Money // Total assigned limit in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  hasInternationalLimit?: boolean | undefined
  internationalCreditLimitUSD?: number | undefined // Optional USD credit limit
  monthlyMaintenanceFeeCents?: Money | undefined // Optional fixed monthly maintenance fee in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  monthlyMaintenanceFeeCurrency?: 'CLP' | 'UF' | undefined
  monthlyMaintenanceFeeAmount?: number | undefined // Raw entered value (e.g. 0.15 UF or 4500 CLP)
  maintenanceFeeWaiverThresholdCents?: Money | undefined // Optional spending threshold to waive monthly fee
  closingDay: number // Cycle closing day of month (1-31)
  dueDay: number // Payment due day of month (1-31)
  plastics: CreditCardPlastic[] // Primary + additional cards
  paidPeriods?: Period[] | undefined // List of billing periods (YYYY-MM) paid by user
  createdAt: ISODate
  updatedAt: ISODate
}

export type PurchasePayerType = 'PROPIO' | 'TERCERO'
export type ThirdPartyReceivableStatus = 'PENDIENTE' | 'COBRADO_PARCIAL' | 'COBRADO_TOTAL'

export interface ThirdPartyRepayment {
  id: UUID
  amountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  paymentDate: ISODate
  destinationAccount?: string | undefined // e.g., "Banco Estado Cuenta Corriente"
  notes?: string | undefined
}

export interface ThirdPartyReceivable {
  id: UUID
  thirdPartyName: string // Responsible contact person
  purchaseId: UUID
  totalOwedCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  amountCollectedCents: Money // Sum of repayments in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  status: ThirdPartyReceivableStatus
  repayments: ThirdPartyRepayment[]
}

export interface CreditCardPurchase {
  id: UUID
  accountId: UUID
  plasticId: UUID // Plastic used for the purchase
  description: string
  purchaseDate: ISODate
  totalAmountCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  currency?: 'CLP' | 'USD' | undefined // Defaults to 'CLP' when omitted
  internationalAmountUSD?: number | undefined // Amount in USD when currency === 'USD'
  categoryId?: UUID | undefined // Optional consumption category ID
  totalInstallments: number // 1 = single payment / no installments
  firstInstallmentPeriod: Period // YYYY-MM calculated from purchaseDate vs closingDay
  payerType: PurchasePayerType
  thirdPartyReceivable?: ThirdPartyReceivable | undefined
  createdAt: ISODate
  updatedAt: ISODate
}

/** The decrypted JSON structure stored in credit_cards.enc */
export interface CreditCardsStore {
  accounts: Record<UUID, CreditCardAccount>
  purchases: Record<UUID, CreditCardPurchase>
  schemaVersion?: string | undefined
}

// ─── Patrimony: Accounts, Savings Goals & Transfers ──────────────────────────

export type FinancialAccountType = 'BANK_CHECKING' | 'CASH' | 'SAVINGS' | 'INVESTMENT'

export interface FinancialAccount {
  id: UUID
  name: string
  institution?: string | undefined
  type: FinancialAccountType
  initialBalanceCents: Money // in integer CLP pesos (misnomer *Cents kept for schema compatibility)
  reconciledAt: ISODate
  currency?: 'CLP' | 'USD' | 'UF' | undefined
  notes?: string | undefined
  isArchived?: boolean | undefined
  createdAt: ISODate
  updatedAt: ISODate
}

export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'PAUSED'

export interface SavingsGoal {
  id: UUID
  name: string
  targetAmountCents: Money
  currentAmountCents: Money
  linkedAccountId?: UUID | undefined
  targetDate?: ISODate | undefined
  status: GoalStatus
  createdAt: ISODate
  updatedAt: ISODate
}

export type PatrimonialTransferType =
  | 'SAVINGS_CONTRIBUTION'
  | 'INVESTMENT_CONTRIBUTION'
  | 'WITHDRAWAL'
  | 'INTERNAL_TRANSFER'
  | 'BALANCE_ADJUSTMENT'

export interface PatrimonialTransfer {
  id: UUID
  fromAccountId?: UUID | undefined
  toAccountId?: UUID | undefined
  goalId?: UUID | undefined
  amountCents: Money
  transferDate: ISODate
  period: Period
  type: PatrimonialTransferType
  description: string
  createdAt: ISODate
}

/** The decrypted JSON structure stored in accounts.enc */
export interface AccountsStore {
  accounts: Record<UUID, FinancialAccount>
  goals: Record<UUID, SavingsGoal>
  transfers: Record<UUID, PatrimonialTransfer>
  schemaVersion?: string | undefined
}
