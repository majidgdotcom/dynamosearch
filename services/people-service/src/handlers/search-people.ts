import { APIGatewayProxyEvent } from 'aws-lambda';
import { z }                    from 'zod';
import { PeopleUseCases }       from '../application/people.use-cases';
import { DynamoPeopleRepository } from '../infrastructure/dynamo-people.repository';
import { response, withErrorHandling } from './_base';
import { MIN_PREFIX_LEN }       from '../utils/token.utils';

const useCases = new PeopleUseCases(new DynamoPeopleRepository());

const QuerySchema = z.object({
  q:      z.string().min(1).max(200).trim(),
  limit:  z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().optional(),
});

/**
 * GET /people/search?q=<query>&limit=20&cursor=<base64>  — public
 *
 * Full-text search across firstName, lastName, job, placeOfBirth.
 * Uses the DynamoDB inverted token-prefix index.
 * Results sorted newest-first with cursor-based pagination.
 *
 * Examples:
 *   ?q=majid         → people whose firstName/lastName/job/birthplace starts with "majid"
 *   ?q=majid eng     → people matching BOTH "majid" AND "eng" (AND semantics)
 *   ?q=teh software  → people born in Tehran AND working in software
 */
export const handler = withErrorHandling(async (event: APIGatewayProxyEvent) => {
  const parsed = QuerySchema.safeParse(event.queryStringParameters ?? {});

  if (!parsed.success) {
    return response(400, {
      success: false,
      error:   'Invalid query parameters',
      code:    'VALIDATION_ERROR',
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const { q, limit, cursor } = parsed.data;

  const cursorSk = cursor
    ? Buffer.from(cursor, 'base64url').toString('utf-8')
    : undefined;

  const result = await useCases.searchByText(q, limit, cursorSk);

  const nextCursor = result.lastCursorSk
    ? Buffer.from(result.lastCursorSk).toString('base64url')
    : undefined;

  return response(200, {
    success:    true,
    data:       result.items,
    count:      result.items.length,
    query:      q,
    cursor:     nextCursor,
    searchable: q.trim().length >= MIN_PREFIX_LEN,
  });
});
