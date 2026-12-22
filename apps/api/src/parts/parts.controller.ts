import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { Cacheable } from '../common/public-cache';
import { ListPartsDto } from './list-parts.dto';
import { PartsService } from './parts.service';
import { PartBrandOption, PartCategoryOption, PartDetail, PartList } from './parts.types';

@ApiTags('parts')
@Controller('parts')
export class PartsController {
  constructor(private readonly parts: PartsService) {}

  @Get()
  @Cacheable(30)
  @ApiOkResponse({ type: PartList })
  @ApiErrors(400)
  list(@Query() q: ListPartsDto): Promise<PartList> {
    return this.parts.list(q);
  }

  @Get(':slug')
  @Cacheable(30)
  @ApiOkResponse({ type: PartDetail })
  /* The reviewer asked for this 400 to stay documented until they have reviewed the
     evidence. It is a documented answer the route cannot produce: `slug` is a path
     segment with a primitive metatype, which the global ValidationPipe skips, so any
     slug is answered 200 or 404. Restored by instruction, not because it is reachable;
     contract.spec reports GET /parts/{slug} 400 as unexercised until that is decided. */
  @ApiErrors(400, 404)
  one(@Param('slug') slug: string): Promise<PartDetail> {
    return this.parts.one(slug);
  }
}

@ApiTags('parts')
@Controller('part-brands')
export class PartBrandsController {
  constructor(private readonly parts: PartsService) {}

  @Get()
  @Cacheable(30)
  @ApiOkResponse({ type: [PartBrandOption] })
  list(): Promise<PartBrandOption[]> {
    return this.parts.brands();
  }
}

@ApiTags('parts')
@Controller('part-categories')
export class PartCategoriesController {
  constructor(private readonly parts: PartsService) {}

  @Get()
  @Cacheable(30)
  @ApiOkResponse({ type: [PartCategoryOption] })
  list(): Promise<PartCategoryOption[]> {
    return this.parts.categories();
  }
}
