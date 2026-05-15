import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { ZodError } from 'zod';
import {
  EmailConflictError,
  PersonNotFoundError,
  PersonValidationError,
} from '../application/people.use-cases';

type HandlerFn = (event: APIGatewayProxyEvent) => Promise<APIGatewayProxyResult>;

export function withErrorHandling(fn: HandlerFn): HandlerFn {
  return async event => {
    try {
      return await fn(event);
    } catch (err) {
      if (err instanceof ZodError) {
        return response(400, {
          success: false,
          error:   'Validation error',
          code:    'VALIDATION_ERROR',
          details: err.flatten().fieldErrors,
        });
      }
      if (err instanceof PersonNotFoundError) {
        return response(404, { success: false, error: err.message, code: 'NOT_FOUND' });
      }
      if (err instanceof EmailConflictError) {
        return response(409, { success: false, error: err.message, code: 'CONFLICT' });
      }
      if (err instanceof PersonValidationError) {
        return response(422, { success: false, error: err.message, code: 'UNPROCESSABLE' });
      }
      if (err instanceof Error && err.message.startsWith('FORBIDDEN')) {
        return response(403, { success: false, error: err.message, code: 'FORBIDDEN' });
      }
      console.error('[people-service] Unhandled error:', err);
      return response(500, { success: false, error: 'Internal server error', code: 'INTERNAL' });
    }
  };
}

export function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type':                     'application/json',
      'Access-Control-Allow-Origin':      '*',
      'Access-Control-Allow-Credentials': 'true',
    },
    body: JSON.stringify(body),
  };
}

/** Throws FORBIDDEN if the caller is not in the Cognito "admin" group. */
export function assertAdmin(event: APIGatewayProxyEvent): void {
  const claims    = event.requestContext.authorizer?.claims ?? {};
  const rawGroups = claims['cognito:groups'] ?? '';
  const groups: string[] = Array.isArray(rawGroups)
    ? rawGroups
    : String(rawGroups).split(',').map((g: string) => g.trim()).filter(Boolean);

  if (!groups.includes('admin')) {
    throw new Error('FORBIDDEN: admin access required');
  }
}
