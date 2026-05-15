import { APIGatewayProxyEvent } from 'aws-lambda';
import { PeopleUseCases }       from '../application/people.use-cases';
import { DynamoPeopleRepository } from '../infrastructure/dynamo-people.repository';
import { response, withErrorHandling } from './_base';

const useCases = new PeopleUseCases(new DynamoPeopleRepository());

/** GET /people/{id}  — public */
export const handler = withErrorHandling(async (event: APIGatewayProxyEvent) => {
  const id = event.pathParameters?.id;
  if (!id) return response(400, { success: false, error: 'Missing id', code: 'VALIDATION_ERROR' });

  const person = await useCases.getPersonById(id);
  return response(200, { success: true, data: person });
});
