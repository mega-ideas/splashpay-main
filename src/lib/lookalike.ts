// Address poisoning: a scammer makes a wallet whose address starts or ends
// like one you use, sends you a tiny amount so it sits in your history, and
// hopes you copy it next time. Splashz shows addresses as ··last4, so a fake
// only has to copy the end. Two honest base58 addresses share four end
// characters by chance about once in ten million pairs, so any address that
// does is treated as a lookalike of the one it copies.

export interface KnownAddress {
  address: string;
  /** How the warning names it: "your saved Hata address", "@aisyah". */
  label: string;
}

/** How many characters two addresses share at the start and at the end. */
export function sharedEnds(a: string, b: string): { start: number; end: number } {
  const max = Math.min(a.length, b.length);
  let start = 0;
  while (start < max && a[start] === b[start]) start++;
  let end = 0;
  while (end < max - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, end };
}

/** Different addresses with the same first or last 4 characters, or 5 between the two ends. */
export function addressesLookAlike(a: string, b: string): boolean {
  if (a === b) return false;
  const { start, end } = sharedEnds(a, b);
  return start >= 4 || end >= 4 || start + end >= 5;
}

/** The first known address that this one imitates, if any. */
export function findLookalike(candidate: string, known: readonly KnownAddress[]): KnownAddress | null {
  return known.find((k) => addressesLookAlike(k.address, candidate)) ?? null;
}

export interface AddressPart {
  text: string;
  /** True for the matching start and end; false for the middle that differs. */
  same: boolean;
}

/** Split `address` into its shared start, different middle and shared end against `other`. */
export function addressParts(address: string, other: string): AddressPart[] {
  const { start, end } = sharedEnds(address, other);
  const parts: AddressPart[] = [
    { text: address.slice(0, start), same: true },
    { text: address.slice(start, address.length - end), same: false },
    { text: address.slice(address.length - end), same: true },
  ];
  return parts.filter((p) => p.text.length > 0);
}
