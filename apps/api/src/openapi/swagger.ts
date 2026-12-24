import { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { buildOpenApi } from './spec';

/**
 * WP39: Swagger UI for the contract in ./spec.ts. The UI sits under the API's own path
 * (`/api/docs`) and the document it renders sits next to it (`/api/docs-json`), so the API's
 * documentation is served by the API and not by a second server.
 */
export const SWAGGER_UI_PATH = 'api/docs';
export const SWAGGER_JSON_PATH = 'api/docs-json';

/** Mounts the UI. Called once from `configureApp`, so tests serve the same routes as the app. */
export function mountSwagger(app: INestApplication): void {
  SwaggerModule.setup(SWAGGER_UI_PATH, app, () => buildOpenApi(app), {
    jsonDocumentUrl: SWAGGER_JSON_PATH,
    customSiteTitle: 'Global Automotive Platform API',
  });
}
