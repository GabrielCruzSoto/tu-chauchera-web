import { describe, it, expect } from 'vitest'
import {
  normalizeContactName,
  levenshteinDistance,
  findExactDuplicateContact,
  findSimilarContacts,
  formatContactLabel,
  getContactUsageCount,
  findUnregisteredLegacyNames,
} from './contactMatching'
import { toMoney } from '@/shared/types/money'
import type { Obligation, ThirdPartyContact } from '@/shared/types/domain'

const makeContact = (id: string, name: string, relationship?: string): ThirdPartyContact => ({
  id,
  name,
  relationship,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
})

const makeP2PObl = (
  id: string,
  thirdPartyName: string,
  thirdPartyContactId?: string,
  status: Obligation['status'] = 'PENDING',
): Obligation => ({
  id,
  type: 'P2P_DEBT',
  categoryId: 'cat-1',
  subcategory: thirdPartyName,
  detail: 'Préstamo',
  totalAmountCents: toMoney(100000),
  totalInstallments: 1,
  currentInstallment: 1,
  installmentAmountCents: toMoney(100000),
  startDate: '2026-01-01',
  dueDay: 10,
  status,
  p2pMetadata: {
    role: 'DIRECT_LOAN_TAKEN',
    thirdPartyContactId,
    thirdPartyName,
    productDescription: 'Préstamo',
    baseInstallmentAmountCents: toMoney(100000),
    totalMonthlyChargeCents: toMoney(100000),
  },
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
})

describe('contactMatching utilities', () => {
  it('normalizes casing, accents, and extra whitespace', () => {
    expect(normalizeContactName('  Jonáthan   Pérez  ')).toBe('jonathan perez')
    expect(normalizeContactName('MARÍA JOSÉ')).toBe('maria jose')
  })

  it('computes levenshtein distance accurately', () => {
    expect(levenshteinDistance('jonathan', 'jonatan')).toBe(1)
    expect(levenshteinDistance('jonathan', 'jhonatan')).toBe(2)
    expect(levenshteinDistance('ana', 'ana')).toBe(0)
    expect(levenshteinDistance('', 'abc')).toBe(3)
  })

  it('detects exact duplicate contacts ignoring case, accents, and spaces', () => {
    const contacts = [makeContact('c1', 'Jonathan Pérez'), makeContact('c2', 'María')]
    expect(findExactDuplicateContact(contacts, '  jonathan   perez ')?.id).toBe('c1')
    expect(findExactDuplicateContact(contacts, 'maria')?.id).toBe('c2')
    expect(findExactDuplicateContact(contacts, 'Jonathan Pérez', 'c1')).toBeUndefined()
    expect(findExactDuplicateContact(contacts, 'Pedro')).toBeUndefined()
  })

  it('detects similar contacts for typos and partial matches without flagging exact or unrelated names', () => {
    const contacts = [
      makeContact('c1', 'Jonathan'),
      makeContact('c2', 'Jonathan Pérez'),
      makeContact('c3', 'Carlos'),
    ]

    expect(findSimilarContacts(contacts, 'Jonatan').map(c => c.id)).toEqual(['c1'])
    expect(findSimilarContacts(contacts, 'Jhonatan').map(c => c.id)).toEqual(['c1'])
    // Exact match 'Jonathan' is excluded; 'Jonathan Pérez' is flagged as substring match
    expect(findSimilarContacts(contacts, 'Jonathan').map(c => c.id)).toEqual(['c2'])
    expect(findSimilarContacts(contacts, 'Fernanda')).toEqual([])
    expect(findSimilarContacts(contacts, 'Jo')).toEqual([])
  })

  it('formats contact label with optional relationship', () => {
    expect(formatContactLabel(makeContact('c1', 'Jonathan', 'Hermano'))).toBe('Jonathan (Hermano)')
    expect(formatContactLabel(makeContact('c2', 'Jonathan'))).toBe('Jonathan')
  })

  it('counts active P2P obligations by id or fallback normalized name', () => {
    const jonathan = makeContact('c1', 'Jonathan')
    const obligations: Record<string, Obligation> = {
      o1: makeP2PObl('o1', 'Jonathan', 'c1'),
      o2: makeP2PObl('o2', 'jonáthan', undefined),
      o3: makeP2PObl('o3', 'Jonathan', 'c1', 'DELETED'),
      o4: makeP2PObl('o4', 'Jonathan', 'c-other'),
    }

    expect(getContactUsageCount(jonathan, obligations)).toBe(2)
  })

  it('extracts deduplicated unregistered legacy names', () => {
    const contacts: Record<string, ThirdPartyContact> = {
      c1: makeContact('c1', 'Jonathan'),
    }
    const obligations: Record<string, Obligation> = {
      o1: makeP2PObl('o1', 'Jonathan', 'c1'),
      o2: makeP2PObl('o2', 'jonathan', undefined),
      o3: makeP2PObl('o3', 'Jonatan', undefined),
      o4: makeP2PObl('o4', 'jonatán', undefined),
      o5: makeP2PObl('o5', 'Camila', undefined),
      o6: makeP2PObl('o6', 'Borrado', undefined, 'DELETED'),
    }

    expect(findUnregisteredLegacyNames(obligations, contacts)).toEqual(['Camila', 'Jonatan'])
  })
})
