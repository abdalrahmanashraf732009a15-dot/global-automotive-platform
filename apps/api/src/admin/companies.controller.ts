import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { CompaniesService } from './companies.service';
import {
  CompanyDetail,
  CompanyList,
  ListCompaniesQuery,
  OutreachFollowUp,
  OutreachQueue,
  OutreachQueueQuery,
  OutreachTouch,
  RecordTouchDto,
  ScheduleFollowUpDto,
} from './companies.dto';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The company CRM, for staff: what was said to which company, when the next word is
 * due, and what each company has granted. Reading it and writing it are admin work -
 * a touch carries a company's address and the words exchanged with it.
 *
 * No route here sends a message. `POST .../touches` records one that already went,
 * and `POST .../follow-up` records a date, which is why the second one cannot carry
 * an addressee.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/companies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @ApiOkResponse({ type: CompanyList })
  @ApiErrors(400, 401, 403)
  @Get()
  list(@Query() q: ListCompaniesQuery) {
    return this.companies.list(q);
  }

  /** The list to work through: follow-ups due on or before a day, soonest first. */
  @ApiOkResponse({ type: OutreachQueue })
  @ApiErrors(400, 401, 403)
  @Get('outreach/queue')
  queue(@Query() q: OutreachQueueQuery) {
    return this.companies.queue(q.on);
  }

  @ApiOkResponse({ type: CompanyDetail })
  @ApiErrors(400, 401, 403, 404)
  @Get(':id')
  async get(@Param('id') id: string): Promise<CompanyDetail> {
    assertSlug(id);
    const company = await this.companies.findById(id);
    if (!company)
      throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Company not found' });
    return company;
  }

  /** Records a message that already went, or one that came back. It does not send. */
  @ApiCreatedResponse({ type: OutreachTouch })
  @ApiErrors(400, 401, 403, 404)
  @Post(':id/touches')
  recordTouch(
    @Param('id') id: string,
    @Body() dto: RecordTouchDto,
    @Req() req: AuthedRequest,
  ): Promise<OutreachTouch> {
    assertSlug(id);
    return this.companies.recordTouch(id, dto, req.user.sub);
  }

  /** Sets the day the next word is due, replacing the date already set for this company. */
  @ApiOkResponse({ type: OutreachFollowUp })
  @ApiErrors(400, 401, 403, 404)
  @Post(':id/follow-up')
  @HttpCode(200)
  scheduleFollowUp(
    @Param('id') id: string,
    @Body() dto: ScheduleFollowUpDto,
  ): Promise<OutreachFollowUp> {
    assertSlug(id);
    return this.companies.scheduleFollowUp(id, dto);
  }
}

function assertSlug(id: string): void {
  if (!SLUG.test(id)) {
    throw new BadRequestException({
      code: 'INVALID_COMPANY_ID',
      message: 'a company id is a catalogue slug, e.g. mercedes-benz',
    });
  }
}
