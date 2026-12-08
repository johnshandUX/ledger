export type SyntheticFxRate = Readonly<{
  quoteConvention: "destination-per-source";
  numerator: number;
  denominator: number;
  precision: 6;
  rounding: "nearest-minor-unit-half-up";
}>;

export function convertMinorUnits(sourceMinor: number, rate: SyntheticFxRate): number {
  assertSafePositive(sourceMinor, "sourceMinor");
  assertSafePositive(rate.numerator, "rate.numerator");
  assertSafePositive(rate.denominator, "rate.denominator");
  const scaled = BigInt(sourceMinor) * BigInt(rate.numerator);
  const denominator = BigInt(rate.denominator);
  const quotient = scaled / denominator;
  const remainder = scaled % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  const result = Number(rounded);
  if (!Number.isSafeInteger(result)) throw new RangeError("Converted amount exceeds safe integer range.");
  return result;
}

export function deterministicGbpUsdRate(businessDate: string, seed: number): SyntheticFxRate {
  const month = Number(businessDate.slice(5, 7));
  const year = Number(businessDate.slice(0, 4));
  const basisPoints = 1_230_000 + ((year * 37 + month * 791 + seed) % 91_000);
  return Object.freeze({
    quoteConvention: "destination-per-source",
    numerator: basisPoints,
    denominator: 1_000_000,
    precision: 6,
    rounding: "nearest-minor-unit-half-up",
  });
}

function assertSafePositive(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError(`${field} must be a positive safe integer.`);
}
