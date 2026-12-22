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
  // A slug is a path segment, so no request reaches this route and fails validation:
  // the only answer it documents besides 200 is the 404.
  @ApiErrors(404)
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
