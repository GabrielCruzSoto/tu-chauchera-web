import { describe, it, expect } from 'vitest'
import { isP2PReceivable, isP2PPayable, isP2PCardRole, getP2PRoleMeta } from './p2pRoles'

describe('p2pRoles utilities', () => {
  it('classifies receivable roles accurately', () => {
    expect(isP2PReceivable('LENT_MY_CARD')).toBe(true)
    expect(isP2PReceivable('DIRECT_LOAN_GIVEN')).toBe(true)
    expect(isP2PReceivable('USED_THEIR_CARD')).toBe(false)
    expect(isP2PReceivable('DIRECT_LOAN_TAKEN')).toBe(false)
    expect(isP2PReceivable(undefined)).toBe(false)
  })

  it('classifies payable roles accurately', () => {
    expect(isP2PPayable('USED_THEIR_CARD')).toBe(true)
    expect(isP2PPayable('DIRECT_LOAN_TAKEN')).toBe(true)
    expect(isP2PPayable('LENT_MY_CARD')).toBe(false)
    expect(isP2PPayable('DIRECT_LOAN_GIVEN')).toBe(false)
    expect(isP2PPayable(undefined)).toBe(false)
  })

  it('classifies card-based roles accurately', () => {
    expect(isP2PCardRole('LENT_MY_CARD')).toBe(true)
    expect(isP2PCardRole('USED_THEIR_CARD')).toBe(true)
    expect(isP2PCardRole('DIRECT_LOAN_GIVEN')).toBe(false)
    expect(isP2PCardRole('DIRECT_LOAN_TAKEN')).toBe(false)
    expect(isP2PCardRole(undefined)).toBe(false)
  })

  it('returns accurate metadata for all 4 P2P roles and undefined fallback', () => {
    expect(getP2PRoleMeta('LENT_MY_CARD')).toEqual({
      role: 'LENT_MY_CARD',
      direction: 'RECEIVABLE',
      directionLabel: 'Me deben',
      actionLabel: 'Por cobrar',
      icon: '💳',
      shortLabel: 'Presté tarjeta',
      badgeLabel: '💳 Presté tarjeta · Me deben',
      badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    })

    expect(getP2PRoleMeta('DIRECT_LOAN_GIVEN')).toEqual({
      role: 'DIRECT_LOAN_GIVEN',
      direction: 'RECEIVABLE',
      directionLabel: 'Me deben',
      actionLabel: 'Por cobrar',
      icon: '🤝',
      shortLabel: 'Presté dinero',
      badgeLabel: '🤝 Presté dinero · Me deben',
      badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    })

    expect(getP2PRoleMeta('USED_THEIR_CARD')).toEqual({
      role: 'USED_THEIR_CARD',
      direction: 'PAYABLE',
      directionLabel: 'Le debo',
      actionLabel: 'Por pagar',
      icon: '🛍️',
      shortLabel: 'Usé tarjeta ajena',
      badgeLabel: '🛍️ Usé tarjeta · Le debo',
      badgeClasses: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    })

    expect(getP2PRoleMeta('DIRECT_LOAN_TAKEN')).toEqual({
      role: 'DIRECT_LOAN_TAKEN',
      direction: 'PAYABLE',
      directionLabel: 'Le debo',
      actionLabel: 'Por pagar',
      icon: '💸',
      shortLabel: 'Me prestaron',
      badgeLabel: '💸 Me prestaron · Le debo',
      badgeClasses: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    })

    expect(getP2PRoleMeta(undefined)).toEqual({
      role: undefined,
      direction: 'UNKNOWN',
      directionLabel: 'Terceros',
      actionLabel: 'P2P',
      icon: '👥',
      shortLabel: 'P2P',
      badgeLabel: '👥 P2P',
      badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    })
  })
})
