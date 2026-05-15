import { APIGatewayProxyEvent } from 'aws-lambda';
import { PeopleUseCases }       from '../application/people.use-cases';
import { DynamoPeopleRepository } from '../infrastructure/dynamo-people.repository';
import { assertAdmin, response, withErrorHandling } from './_base';

const useCases = new PeopleUseCases(new DynamoPeopleRepository());

/** DELETE /people/{id}  — admin only */
export const handler = withErrorHandling(async (event: APIGatewayProxyEvent) => {
  assertAdmin(event);

  const id = event.pathParameters?.id;
  if (!id) return response(400, { success: false, error: 'Missing id', code: 'VALIDATION_ERROR' });

  await useCases.deletePerson(id);
  return response(200, { success: true, message: 'Person deleted' });
});
