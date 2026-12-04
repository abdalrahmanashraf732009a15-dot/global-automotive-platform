import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { BuildsService, type BuildComparisonRow } from './builds.service';

@Controller('builds')
export class BuildsController {
  constructor(private readonly builds: BuildsService) {}

  /** GET /builds/:id/compare/:otherId - the side-by-side comparison for two saved builds. */
  @Get(':id/compare/:otherId')
  compare(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('otherId', new ParseUUIDPipe()) otherId: string,
  ): Promise<BuildComparisonRow[]> {
    return this.builds.compare(id, otherId);
  }
}
