import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Cacheable } from '../common/public-cache';
import { CatalogueService } from './catalogue.service';
import { CatalogueFacets } from './catalogue.types';

/** The catalogue page's controls, from the catalogue itself.
 *
 *  Its own path, not a child of `/vehicles`: `GET /vehicles/:id` parses its id as a
 *  UUID, so `/vehicles/brands` would be answered by that route with a 400. */
@ApiTags('catalogue')
@Controller('catalogue')
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get('facets')
  @Cacheable(30)
  @ApiOkResponse({ type: CatalogueFacets })
  facets(): Promise<CatalogueFacets> {
    return this.catalogue.facets();
  }
}
