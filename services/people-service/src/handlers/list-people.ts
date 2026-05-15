import { APIGatewayProxyEvent } from 'aws-lambda';
import { z }                    from 'zod';
import { PeopleUseCases }       from '../application/people.use-cases';
import { DynamoPeopleRepository } from '../infrastructure/dynamo-people.repository';
import { response, withErrorHandling } from './_base';

const useCases = new PeopleUseCases(new DynamoPeopleRepository());

const QuerySchema = z.object({
  limit:   z.coerce.number().int().min(1).max(50).default(20),
  lastKey: z.string().optional(),
});

/** GET /people?limit=20&lastKey=<cursor>  — public, paginated */
export const handler = withErrorHandling(async (event: APIGatewayProxyEvent) => {
  const { limit, lastKey } = QuerySchema.parse(event.queryStringParameters ?? {});
  const result = await useCases.listPeople(limit, lastKey);

  return response(200, {
    success: true,
    data:    result.items,
    count:   result.items.length,
    lastKey: result.lastKey,
  });
});
