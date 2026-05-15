import { APIGatewayProxyEvent } from 'aws-lambda';
import { CreatePersonSchema }   from '@dynamosearch/shared';
import { PeopleUseCases }       from '../application/people.use-cases';
import { DynamoPeopleRepository } from '../infrastructure/dynamo-people.repository';
import { assertAdmin, response, withErrorHandling } from './_base';

const useCases = new PeopleUseCases(new DynamoPeopleRepository());

/** POST /people  — admin only */
export const handler = withErrorHandling(async (event: APIGatewayProxyEvent) => {
  assertAdmin(event);

  const body   = CreatePersonSchema.parse(JSON.parse(event.body ?? '{}'));
  const person = await useCases.createPerson(
    body.firstName,
    body.lastName,
    body.email,
    body.phone,
    body.placeOfBirth,
    body.job,
  );

  return response(201, { success: true, data: person });
});
