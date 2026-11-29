/**
 * Idempotency Key Generator
 * Generates a unique key per user submission intent so slow-network retries
 * safely deduplicate on the backend without creating duplicate records.
 */

export const generateIdempotencyKey = (prefix = 'req') => {
  const rand = Math.random().toString(36).slice(2, 10);
  const rand2 = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}${rand2}`;
};
