import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import { CreateOfferReportDto, OfferReportResponse } from './moderation.dto';
import { ModerationService } from './moderation.service';

/** The signed-in user's own penalties: a warn/suspension is never silent. */
@ApiTags('moderation')
@ApiBearerAuth()
@Controller('moderation')
@UseGuards(JwtAuthGuard)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @ApiErrors(401)
  @Get('me/penalties')
  myPenalties(@Req() req: AuthedRequest) {
    return this.moderation.myPenalties(req.user.sub);
  }
}

/** Buyer report against a dealer part offer (بلاغ عرض). */
@ApiTags('parts-marketplace')
@ApiBearerAuth()
@Controller('part-offers')
export class OfferReportController {
  constructor(private readonly moderation: ModerationService) {}

  @ApiOkResponse({ type: OfferReportResponse })
  @ApiErrors(400, 401, 403, 404, 409)
  @Post(':id/report')
  @UseGuards(JwtAuthGuard)
  report(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateOfferReportDto,
  ) {
    return this.moderation.createOfferReport(req.user.sub, id, dto);
  }
}
