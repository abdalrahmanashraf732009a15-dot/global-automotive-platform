import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { BuildsService } from './builds.service';
import { BuildComparison } from './builds.types';

@ApiTags('builds')
@Controller('builds')
export class BuildsController {
  constructor(private readonly builds: BuildsService) {}

  /** GET /builds/:id/compare/:otherId - the side-by-side comparison for two saved builds. */
  @Get(':id/compare/:otherId')
  @ApiOkResponse({ type: BuildComparison })
  @ApiErrors(400, 404)
  compare(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('otherId', ParseUUIDPipe) otherId: string,
  ): Promise<BuildComparison> {
    return this.builds.compare(id, otherId);
  }
}
