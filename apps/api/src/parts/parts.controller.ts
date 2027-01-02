import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { ListPartsDto } from './list-parts.dto';
import { PartsService } from './parts.service';
import { PartBrandOption, PartCategoryOption, PartDetail, PartList } from './parts.types';

@ApiTags('parts')
/* No public cache on catalogue parts: a rejected/deprecated part must
   disappear on the next request, not after a cache window. */
@Controller('parts')
export class PartsController {
  constructor(private readonly parts: PartsService) {}

  @Get()
  @ApiOkResponse({ type: PartList })
  @ApiErrors(400)
  list(@Query() q: ListPartsDto): Promise<PartList> {
    return this.parts.list(q);
  }

  @Get(':slug')
  @ApiOkResponse({ type: PartDetail })
  /* No 400 is documented here, and that is a measurement rather than a preference: a
     slug is a path segment with a primitive metatype, which the global ValidationPipe
     skips, so every slug is answered 200 or 404. Four cases (unknown, empty, very long,
     symbols) were measured over HTTP and all four end in this handler's 404; the only
     400 on the parts surface comes from the list query and stays documented on the list
     route. The external web proxy in front of this API was NOT measured: it lives
     outside this repository. */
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
  @ApiOkResponse({ type: [PartCategoryOption] })
  list(): Promise<PartCategoryOption[]> {
    return this.parts.categories();
  }
}
