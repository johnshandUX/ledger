export type EventIdentityInput = Readonly<{
  generatorVersion: string;
  seed: number;
  organisationId: string;
  scopeId: string;
  activityRuleId: string;
  businessDate: string;
  occurrenceKey: string;
}>;

export function canonicalEventIdentity(input: EventIdentityInput): string {
  return `event-${stableHash(canonicalEncode(input))}`;
}

export function canonicalPostingIdentity(eventId: string, role: string): string {
  return `posting-${stableHash(`${eventId}\u001f${role}`)}`;
}

export function canonicalRelationshipIdentity(eventId: string): string {
  return `transfer-${stableHash(eventId)}`;
}

export function ruleLocalInteger(key: string, minimum: number, maximum: number): number {
  if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || maximum < minimum) {
    throw new RangeError("A valid integer range is required.");
  }
  const span = BigInt(maximum - minimum + 1);
  return minimum + Number(hashBigInt(key) % span);
}

function canonicalEncode(input: EventIdentityInput): string {
  return [
    input.generatorVersion,
    String(input.seed),
    input.organisationId,
    input.scopeId,
    input.activityRuleId,
    input.businessDate,
    input.occurrenceKey,
  ].map((value) => `${value.length}:${value}`).join("|");
}

function stableHash(value: string): string {
  return hashBigInt(value).toString(36).padStart(13, "0");
}

function hashBigInt(value: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash;
}
