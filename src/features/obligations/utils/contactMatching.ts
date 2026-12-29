import type { Obligation, ThirdPartyContact, UUID } from '@/shared/types/domain'

/**
 * Normalizes a contact name for reliable duplicate and similarity comparisons:
 * trims outer whitespace, collapses internal whitespace, removes diacritics, and lowercases.
 */
export function normalizeContactName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Computes the Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m

  const prev = new Array<number>(n + 1)
  const curr = new Array<number>(n + 1)

  for (let j = 0; j <= n; j++) {
    prev[j] = j
  }

  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      )
    }
    for (let j = 0; j <= n; j++) {
      prev[j] = curr[j] ?? 0
    }
  }

  return prev[n] ?? 0
}

/**
 * Finds an existing contact whose normalized name matches exactly.
 */
export function findExactDuplicateContact(
  contacts: ThirdPartyContact[],
  name: string,
  excludeId?: UUID,
): ThirdPartyContact | undefined {
  const normInput = normalizeContactName(name)
  if (!normInput) return undefined

  return contacts.find(
    c => c.id !== excludeId && normalizeContactName(c.name) === normInput,
  )
}

/**
 * Finds existing contacts with similar names (possible typos or partial matches),
 * excluding exact normalized matches and excludeId.
 */
export function findSimilarContacts(
  contacts: ThirdPartyContact[],
  name: string,
  excludeId?: UUID,
): ThirdPartyContact[] {
  const normInput = normalizeContactName(name)
  if (normInput.length < 3) return []

  return contacts.filter(c => {
    if (c.id === excludeId) return false
    const normCandidate = normalizeContactName(c.name)
    if (!normCandidate || normCandidate === normInput) return false

    const maxDistance = normInput.length >= 4 && normCandidate.length >= 4 ? 2 : 1
    if (levenshteinDistance(normInput, normCandidate) <= maxDistance) {
      return true
    }

    if (
      normInput.length >= 4 &&
      normCandidate.length >= 4 &&
      (normCandidate.includes(normInput) || normInput.includes(normCandidate))
    ) {
      return true
    }

    return false
  })
}

/**
 * Formats a contact label for selects and summaries.
 */
export function formatContactLabel(contact: ThirdPartyContact): string {
  return contact.relationship ? `${contact.name} (${contact.relationship})` : contact.name
}

/**
 * Counts active P2P obligations linked to or matching a given contact.
 */
export function getContactUsageCount(
  contact: ThirdPartyContact,
  obligations: Record<UUID, Obligation>,
): number {
  const normContactName = normalizeContactName(contact.name)
  return Object.values(obligations).filter(obl => {
    if (obl.status === 'DELETED' || obl.type !== 'P2P_DEBT') return false
    if (obl.p2pMetadata?.thirdPartyContactId) {
      return obl.p2pMetadata.thirdPartyContactId === contact.id
    }
    return normalizeContactName(obl.p2pMetadata?.thirdPartyName ?? '') === normContactName
  }).length
}

/**
 * Returns deduplicated legacy third-party names from active P2P obligations
 * that are neither linked to a contact nor match any registered contact by normalized name.
 */
export function findUnregisteredLegacyNames(
  obligations: Record<UUID, Obligation>,
  contacts: Record<UUID, ThirdPartyContact>,
): string[] {
  const registeredNormalized = new Set(
    Object.values(contacts).map(c => normalizeContactName(c.name)),
  )
  const seenNormalized = new Set<string>()
  const result: string[] = []

  for (const obl of Object.values(obligations)) {
    if (obl.status === 'DELETED' || obl.type !== 'P2P_DEBT') continue
    const linkedId = obl.p2pMetadata?.thirdPartyContactId
    if (linkedId && contacts[linkedId]) continue

    const rawName = (obl.p2pMetadata?.thirdPartyName ?? obl.subcategory ?? '').trim()
    if (!rawName) continue

    const normName = normalizeContactName(rawName)
    if (!normName || registeredNormalized.has(normName) || seenNormalized.has(normName)) continue

    seenNormalized.add(normName)
    result.push(rawName)
  }

  return result.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
}
