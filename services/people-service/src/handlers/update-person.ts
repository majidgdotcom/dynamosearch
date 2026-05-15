import { APIGatewayProxyEvent } from 'aws-lambda';
import { UpdatePersonSchema }   from '@dynamosearch/shared';
import { PeopleUseCases }       from '../application/people.use-cases';
import { DynamoPeopleRepository } from '../infrastructure/dynamo-people.repository';
import { assertAdmin, response, withErrorHandling } from './_base';

const useCases = new PeopleUseCases(new DynamoPeopleRepository());

/** PUT /people/{id}  — admin only */
export const handler = withErrorHandling(async (event: APIGatewayProxyEvent) => {
  assertAdmin(event);

  const id = event.pathParameters?.id;
  if (!id) return response(400, { success: false, error: 'Missing id', code: 'VALIDATION_ERROR' });

  const body   = UpdatePersonSchema.parse(JSON.parse(event.body ?? '{}'));
  const person = await useCases.updatePerson(id, body);

  return response(200, { success: true, data: person });
});
