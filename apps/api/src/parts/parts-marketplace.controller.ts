import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import {
  CreateOfferDto,
  DealerProfileDto,
  ReviewDealerDto,
  ReviewOfferDto,
  ReviewQueueQueryDto,
  SearchOffersDto,
} from './parts-marketplace.dto';
import { PartsMarketplaceService } from './parts-marketplace.service';

/**
 * Buyer search over dealer offers. Ranking: exact number > trust >
 * completeness > proximity (city) > freshness > price. Only published,
 * unexpired offers from approved dealers are ever returned.
 */
@ApiTags('parts-marketplace')
@Controller('part-offers')
export class PartOffersController {
  constructor(private readonly marketplace: PartsMarketplaceService) {}

  @Get('search')
  search(@Query() q: SearchOffersDto) {
    return this.marketplace.search(q);
  }

  @Get('types')
  types() {
    return this.marketplace.types();
  }

  @Get('suggestions')
  suggestions(@Query('q') q?: string) {
    return this.marketplace.suggestions(q);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.offerDetail(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Req() req: AuthedRequest, @Body() dto: CreateOfferDto) {
    return this.marketplace.createOffer(req.user.sub, dto);
  }

  @Post(':id/submit')
  @UseGuards(JwtAuthGuard)
  submit(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.submitForReview(req.user.sub, id);
  }

  @Post(':id/confirm-availability')
  @UseGuards(JwtAuthGuard)
  confirm(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.confirmAvailability(req.user.sub, id);
  }

  @Post(':id/sold')
  @UseGuards(JwtAuthGuard)
  sold(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.markSold(req.user.sub, id);
  }
}

@ApiTags('parts-marketplace')
@Controller('part-dealers')
export class PartDealersController {
  constructor(private readonly marketplace: PartsMarketplaceService) {}

  @Get(':slug')
  dealer(@Param('slug') slug: string) {
    return this.marketplace.dealerPage(slug);
  }

  @Post('me')
  @UseGuards(JwtAuthGuard)
  profile(@Req() req: AuthedRequest, @Body() dto: DealerProfileDto) {
    return this.marketplace.upsertDealerProfile(req.user.sub, dto);
  }

  @Get('me/offers')
  @UseGuards(JwtAuthGuard)
  myOffers(@Req() req: AuthedRequest) {
    return this.marketplace.myOffers(req.user.sub);
  }
}

@ApiTags('parts-marketplace-admin')
@Controller('admin/part-offers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
export class PartOffersAdminController {
  constructor(private readonly marketplace: PartsMarketplaceService) {}

  @Get('review-queue')
  queue(@Query() q: ReviewQueueQueryDto) {
    return this.marketplace.reviewQueue(q);
  }

  @Get(':id/detail')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.adminOfferDetail(id);
  }

  @Get(':id/audit')
  audit(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.offerAudit(id);
  }

  @Post('expire-stale')
  expireStale() {
    return this.marketplace.expireStale();
  }

  @Get('dealers/queue')
  dealerQueue() {
    return this.marketplace.dealerQueue();
  }

  @Post('dealers/:id/review')
  reviewDealer(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDealerDto,
  ) {
    return this.marketplace.reviewDealer(req.user.sub, id, dto.action);
  }

  @Post(':id/review')
  review(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewOfferDto,
  ) {
    return this.marketplace.review(req.user.sub, id, dto);
  }
}
