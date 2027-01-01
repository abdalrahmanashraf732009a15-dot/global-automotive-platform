import { Controller, Get, Param, ParseUUIDPipe, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BuildsService } from './builds.service';
import { requireSurfaceOpen } from '../config/surface-flags';
import { BuildComparison } from './builds.types';

@ApiTags('builds')
@ApiBearerAuth()
@Controller('builds')
export class BuildsController {
  constructor(private readonly builds: BuildsService) {}

  /**
   * GET /builds/:id/compare/:otherId - the side-by-side comparison for two saved builds.
   * A comparison reads both builds, so the caller has to be allowed to read both of them;
   * the service checks that per build, which is why one rule covers each direction.
   */
  @Get(':id/compare/:otherId')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: BuildComparison })
  @ApiErrors(400, 401, 403, 404)
  compare(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('otherId', ParseUUIDPipe) otherId: string,
    @Req() req: AuthedRequest,
  ): Promise<BuildComparison> {
    /* Saved builds live behind the garage surface: while it is closed in
       production, comparing them is closed too, not a side door. */
    requireSurfaceOpen('garage');
    return this.builds.compare(req.user.sub, id, otherId);
  }
}
