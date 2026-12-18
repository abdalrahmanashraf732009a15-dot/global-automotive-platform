import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { SearchQueryDto, SearchResult } from './search.dto';
import { SearchService } from './search.service';

@ApiTags('search')
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /* No @Cacheable: a search answer belongs to the query that asked for it, and
     an in-process cache would answer a repeat of the same words with a stored
     body while the catalogue moved on. The catalogue list and detail routes are
     cached; this one is not. */
  @Get()
  @ApiOkResponse({ type: SearchResult })
  @ApiErrors(400)
  run(@Query() q: SearchQueryDto): Promise<SearchResult> {
    return this.search.search(q);
  }
}
