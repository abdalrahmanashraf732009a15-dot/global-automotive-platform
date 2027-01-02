import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import {
  CreatePenaltyDto,
  OfferReportList,
  OfferReportListQuery,
  PenaltyList,
  PenaltyListQuery,
  PenaltyResponse,
  ResolveOfferReportDto,
  ResolveOfferReportResponse,
  RevokePenaltyDto,
} from '../moderation/moderation.dto';
import { ModerationService } from '../moderation/moderation.service';
import { AdminModerationService } from './admin-moderation.service';
import {
  ModerationActionDto,
  ModerationActionResponse,
  ModerationList,
  ModerationListQuery,
  ReportList,
  ReportListQuery,
  ResolveReportDto,
  ResolveReportResponse,
} from './admin.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/moderation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
export class AdminModerationController {
  constructor(
    private readonly moderation: AdminModerationService,
    private readonly penalties: ModerationService,
  ) {}

  @ApiOkResponse({ type: ModerationList })
  @ApiErrors(400, 401, 403)
  @Get('items')
  list(@Query() q: ModerationListQuery) {
    return this.moderation.list(q);
  }

  @ApiOkResponse({ type: ModerationActionResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch('items/:type/:id')
  setStatus(
    @Param('type') type: 'post' | 'comment',
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerationActionDto,
    @Req() req: AuthedRequest,
  ) {
    if (type !== 'post' && type !== 'comment')
      throw new BadRequestException({
        code: 'INVALID_TYPE',
        message: 'type must be "post" or "comment"',
      });
    return this.moderation.setStatus(req.user.sub, type, id, dto.status, dto.reason, req.ip ?? '');
  }

  @ApiOkResponse({ type: ReportList })
  @ApiErrors(400, 401, 403)
  @Get('reports')
  listReports(@Query() q: ReportListQuery) {
    return this.moderation.listReports(q);
  }

  @ApiOkResponse({ type: ResolveReportResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch('reports/:id')
  resolveReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveReportDto,
    @Req() req: AuthedRequest,
  ) {
    return this.moderation.resolveReport(
      req.user.sub,
      id,
      dto.action,
      dto.comment ?? dto.reason,
      req.ip ?? '',
    );
  }

  @ApiCreatedResponse({ type: PenaltyResponse })
  @ApiErrors(400, 401, 403, 404)
  @Post('penalties')
  createPenalty(@Body() dto: CreatePenaltyDto, @Req() req: AuthedRequest) {
    return this.penalties.createPenalty(req.user.sub, dto, req.ip ?? '');
  }

  @ApiOkResponse({ type: PenaltyList })
  @ApiErrors(400, 401, 403)
  @Get('penalties')
  listPenalties(@Query() q: PenaltyListQuery) {
    return this.penalties.listPenalties(q);
  }

  @ApiOkResponse({ type: PenaltyResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch('penalties/:id/revoke')
  revokePenalty(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokePenaltyDto,
    @Req() req: AuthedRequest,
  ) {
    return this.penalties.revokePenalty(req.user.sub, id, dto.reason, req.ip ?? '');
  }

  @ApiOkResponse({ type: OfferReportList })
  @ApiErrors(400, 401, 403)
  @Get('offer-reports')
  listOfferReports(@Query() q: OfferReportListQuery) {
    return this.penalties.listOfferReports(q);
  }

  @ApiOkResponse({ type: ResolveOfferReportResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch('offer-reports/:id')
  resolveOfferReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveOfferReportDto,
    @Req() req: AuthedRequest,
  ) {
    return this.penalties.resolveOfferReport(req.user.sub, id, dto, req.ip ?? '');
  }
}
