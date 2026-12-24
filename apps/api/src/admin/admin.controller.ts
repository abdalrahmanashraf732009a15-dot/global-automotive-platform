import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminService } from './admin.service';
import { BulkService } from './bulk.service';
import { ManufacturersService } from './manufacturers.service';
import { ImagesService } from './images.service';
import { Models3dService } from './3d.service';
import {
  ApproveDto,
  CompanyStatusDto,
  CompanyStatusResponse,
  ImageDisplayDto,
  ImageDisplayResponse,
  Model3dStatusDto,
  Model3dStatusResponse,
  RejectDto,
  ReviewActionResponse,
} from './dto/approve.dto';
import { BulkApproveDto, BulkApproveResponse } from './dto/bulk-approve.dto';
import {
  AdminSummary,
  AuditActions,
  AuditActionsQuery,
  AuditList,
  AuditQuery,
  CompaniesList,
  CompaniesQuery,
  ImagesList,
  ImagesQuery,
  Models3dList,
  Models3dQuery,
  ReviewListQuery,
  ReviewQueue,
  ReviewSummary,
} from './dto/filter.dto';

/**
 * The review console's API (WP12, order 042).
 *
 * Admin only: the console is reached through the admin layout, which is already
 * gated on /admin/users, so every route here answers to the same role. Reads are
 * plain queries; every write goes through AdminService, which drives the
 * database's own gates (fn_approve_verified, media_display_guard, license_guard).
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly bulk: BulkService,
    private readonly manufacturers: ManufacturersService,
    private readonly images: ImagesService,
    private readonly models: Models3dService,
  ) {}

  @ApiOkResponse({ type: AdminSummary })
  @ApiErrors(401, 403)
  @Get('summary')
  summary() {
    return this.admin.summary();
  }

  @ApiOkResponse({ type: ReviewSummary })
  @ApiErrors(401, 403)
  @Get('review/summary')
  reviewSummary() {
    return this.admin.reviewSummary();
  }

  @ApiOkResponse({ type: ReviewQueue })
  @ApiErrors(400, 401, 403)
  @Get('review/:table')
  queue(@Param('table') table: string, @Query() q: ReviewListQuery) {
    return this.admin.queue(table, q);
  }

  @ApiOkResponse({ type: BulkApproveResponse })
  @ApiErrors(400, 401, 403)
  @HttpCode(200)
  @Post('review/:table/bulk-approve')
  bulkApprove(
    @Param('table') table: string,
    @Body() dto: BulkApproveDto,
    @Req() req: AuthedRequest,
  ) {
    return this.bulk.approve(table, dto, actorOf(req));
  }

  @ApiOkResponse({ type: ReviewActionResponse })
  @ApiErrors(400, 401, 403, 404, 409)
  @HttpCode(200)
  @Post('review/:table/:id/approve')
  approve(
    @Param('table') table: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveDto,
    @Req() req: AuthedRequest,
  ) {
    return this.admin.approve(table, id, dto, actorOf(req));
  }

  @ApiOkResponse({ type: ReviewActionResponse })
  @ApiErrors(400, 401, 403, 404)
  @HttpCode(200)
  @Post('review/:table/:id/reject')
  reject(
    @Param('table') table: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDto,
    @Req() req: AuthedRequest,
  ) {
    return this.admin.reject(table, id, dto, actorOf(req));
  }

  @ApiOkResponse({ type: AuditList })
  @ApiErrors(400, 401, 403)
  @Get('audit')
  audit(@Query() q: AuditQuery) {
    return this.admin.auditTrail(q);
  }

  @ApiOkResponse({ type: AuditActions })
  @ApiErrors(401, 403)
  @Get('audit/actions')
  auditActions(@Query() q: AuditActionsQuery) {
    return this.admin.auditActions(q);
  }

  @ApiOkResponse({ type: CompaniesList })
  @ApiErrors(401, 403)
  // The catalogue's companies are manufacturers. /admin/companies belongs to
  // WP17's outreach CRM, so this surface names the table it reads.
  @Get('manufacturers')
  companyList(@Query() q: CompaniesQuery) {
    return this.manufacturers.list(q);
  }

  @ApiOkResponse({ type: CompanyStatusResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch('manufacturers/:id')
  companyStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompanyStatusDto,
    @Req() req: AuthedRequest,
  ) {
    return this.manufacturers.setStatus(id, dto, actorOf(req));
  }

  @ApiOkResponse({ type: ImagesList })
  @ApiErrors(401, 403)
  @Get('images')
  imageList(@Query() q: ImagesQuery) {
    return this.images.list(q);
  }

  @ApiOkResponse({ type: ImageDisplayResponse })
  @ApiErrors(400, 401, 403, 404, 409)
  @Patch('images/:id/display')
  imageDisplay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImageDisplayDto,
    @Req() req: AuthedRequest,
  ) {
    return this.images.setDisplay(id, dto, actorOf(req));
  }

  @ApiOkResponse({ type: Models3dList })
  @ApiErrors(401, 403)
  @Get('3d')
  modelList(@Query() q: Models3dQuery) {
    return this.models.list(q);
  }

  @ApiOkResponse({ type: Model3dStatusResponse })
  @ApiErrors(400, 401, 403, 404, 409)
  @Patch('3d/:id')
  modelStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Model3dStatusDto,
    @Req() req: AuthedRequest,
  ) {
    return this.models.setStatus(id, dto, actorOf(req));
  }
}

function actorOf(req: AuthedRequest): { id: string; ip: string } {
  if (!req.user?.sub)
    throw new BadRequestException({ code: 'NO_ACTOR', message: 'A reviewer is required' });
  return { id: req.user.sub, ip: req.ip ?? '' };
}
