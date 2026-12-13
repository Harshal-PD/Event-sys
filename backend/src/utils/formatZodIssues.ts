import type { z } from 'zod';

/**
 * Formats Zod validation issues into a single human-readable summary string.
 */
export function formatZodIssues(
  issues: readonly z.core.$ZodIssue[],
  fallbackPath = 'INPUT',
): string {
  return issues
    .map((issue) => `${issue.path.join('.') || fallbackPath}: ${issue.message}`)
    .join('; ');
}
