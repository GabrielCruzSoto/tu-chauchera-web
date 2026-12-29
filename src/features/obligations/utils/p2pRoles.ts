import type { P2PRole } from '@/shared/types/domain'

export type P2PDirection = 'RECEIVABLE' | 'PAYABLE'

export interface P2PRoleMeta {
  role: P2PRole | undefined
  direction: P2PDirection | 'UNKNOWN'
  directionLabel: string
  actionLabel: string
  icon: string
  shortLabel: string
  badgeLabel: string
  badgeClasses: string
}

export function isP2PReceivable(role?: P2PRole): boolean {
  return role === 'LENT_MY_CARD' || role === 'DIRECT_LOAN_GIVEN'
}

export function isP2PPayable(role?: P2PRole): boolean {
  return role === 'USED_THEIR_CARD' || role === 'DIRECT_LOAN_TAKEN'
}

export function isP2PCardRole(role?: P2PRole): boolean {
  return role === 'LENT_MY_CARD' || role === 'USED_THEIR_CARD'
}

export function getP2PRoleMeta(role?: P2PRole): P2PRoleMeta {
  switch (role) {
    case 'LENT_MY_CARD':
      return {
        role,
        direction: 'RECEIVABLE',
        directionLabel: 'Me deben',
        actionLabel: 'Por cobrar',
        icon: '💳',
        shortLabel: 'Presté tarjeta',
        badgeLabel: '💳 Presté tarjeta · Me deben',
        badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      }
    case 'DIRECT_LOAN_GIVEN':
      return {
        role,
        direction: 'RECEIVABLE',
        directionLabel: 'Me deben',
        actionLabel: 'Por cobrar',
        icon: '🤝',
        shortLabel: 'Presté dinero',
        badgeLabel: '🤝 Presté dinero · Me deben',
        badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      }
    case 'USED_THEIR_CARD':
      return {
        role,
        direction: 'PAYABLE',
        directionLabel: 'Le debo',
        actionLabel: 'Por pagar',
        icon: '🛍️',
        shortLabel: 'Usé tarjeta ajena',
        badgeLabel: '🛍️ Usé tarjeta · Le debo',
        badgeClasses: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      }
    case 'DIRECT_LOAN_TAKEN':
      return {
        role,
        direction: 'PAYABLE',
        directionLabel: 'Le debo',
        actionLabel: 'Por pagar',
        icon: '💸',
        shortLabel: 'Me prestaron',
        badgeLabel: '💸 Me prestaron · Le debo',
        badgeClasses: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      }
    default:
      return {
        role,
        direction: 'UNKNOWN',
        directionLabel: 'Terceros',
        actionLabel: 'P2P',
        icon: '👥',
        shortLabel: 'P2P',
        badgeLabel: '👥 P2P',
        badgeClasses: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      }
  }
}
