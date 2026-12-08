import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiResponse } from '@nestjs/swagger';

/** The one error body every failing route returns (see ErrorFilter). */
export class ErrorResponse {
  @ApiProperty({ example: 404 }) statusCode!: number;
  @ApiProperty({ example: 'NOT_FOUND', description: 'Stable machine code, e.g. USER_NOT_FOUND' })
  code!: string;
  @ApiProperty() message!: string;
  @ApiProperty({ description: 'Echoes the X-Request-Id of the request' }) requestId!: string;
  @ApiProperty({ format: 'date-time' }) timestamp!: string;
  @ApiPropertyOptional({
    type: [String],
    description: 'Validation messages, present when code is VALIDATION_FAILED',
  })
  details?: unknown;
}

const DESCRIPTIONS: Record<number, string> = {
  400: 'Bad request or validation failed',
  401: 'Missing or invalid credentials',
  403: 'Authenticated but not allowed',
  404: 'Not found',
  413: 'A file is larger than MEDIA_MAX_BYTES',
  429: 'Rate limited',
  503: 'Database not reachable',
};

/** Documents the shared error body for each status a route can return. */
export function ApiErrors(...statuses: number[]): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({ status, description: DESCRIPTIONS[status] ?? 'Error', type: ErrorResponse }),
    ),
  );
}
