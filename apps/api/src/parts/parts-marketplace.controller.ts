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
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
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
import {
  AdminOfferDetail,
  ConfirmedOffer,
  CreatedOffer,
  DealerPage,
  DealerProfile,
  DealerQueueItem,
  ExpiredOffers,
  MyOffer,
  OfferAuditEntry,
  OfferDetail,
  OfferSearchResult,
  OfferSuggestions,
  PartTypeInfo,
  ReviewQueueItem,
  ReviewedDealer,
  ReviewedOffer,
  SoldOffer,
  SubmittedOffer,
} from './parts-marketplace.types';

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
  @ApiOkResponse({ type: OfferSearchResult })
  search(@Query() q: SearchOffersDto) {
    return this.marketplace.search(q);
  }

  @Get('types')
  @ApiOkResponse({ type: PartTypeInfo, isArray: true })
  types() {
    return this.marketplace.types();
  }

  @Get('suggestions')
  @ApiOkResponse({ type: OfferSuggestions })
  suggestions(@Query('q') q?: string) {
    return this.marketplace.suggestions(q);
  }

  @Get(':id')
  @ApiOkResponse({ type: OfferDetail })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.offerDetail(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: CreatedOffer })
  create(@Req() req: AuthedRequest, @Body() dto: CreateOfferDto) {
    return this.marketplace.createOffer(req.user.sub, dto);
  }

  @Post(':id/submit')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: SubmittedOffer })
  submit(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.submitForReview(req.user.sub, id);
  }

  @Post(':id/confirm-availability')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: ConfirmedOffer })
  confirm(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.confirmAvailability(req.user.sub, id);
  }

  @Post(':id/sold')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: SoldOffer })
  sold(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.markSold(req.user.sub, id);
  }
}

@ApiTags('parts-marketplace')
@Controller('part-dealers')
export class PartDealersController {
  constructor(private readonly marketplace: PartsMarketplaceService) {}

  @Get(':slug')
  @ApiOkResponse({ type: DealerPage })
  dealer(@Param('slug') slug: string) {
    return this.marketplace.dealerPage(slug);
  }

  @Post('me')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: DealerProfile })
  profile(@Req() req: AuthedRequest, @Body() dto: DealerProfileDto) {
    return this.marketplace.upsertDealerProfile(req.user.sub, dto);
  }

  @Get('me/offers')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: MyOffer, isArray: true })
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
  @ApiOkResponse({ type: ReviewQueueItem, isArray: true })
  queue(@Query() q: ReviewQueueQueryDto) {
    return this.marketplace.reviewQueue(q);
  }

  @Get(':id/detail')
  @ApiOkResponse({ type: AdminOfferDetail })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.adminOfferDetail(id);
  }

  @Get(':id/audit')
  @ApiOkResponse({ type: OfferAuditEntry, isArray: true })
  audit(@Param('id', ParseUUIDPipe) id: string) {
    return this.marketplace.offerAudit(id);
  }

  @Post('expire-stale')
  @ApiCreatedResponse({ type: ExpiredOffers })
  expireStale() {
    return this.marketplace.expireStale();
  }

  @Get('dealers/queue')
  @ApiOkResponse({ type: DealerQueueItem, isArray: true })
  dealerQueue() {
    return this.marketplace.dealerQueue();
  }

  @Post('dealers/:id/review')
  @ApiCreatedResponse({ type: ReviewedDealer })
  reviewDealer(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDealerDto,
  ) {
    return this.marketplace.reviewDealer(req.user.sub, id, dto.action);
  }

  @Post(':id/review')
  @ApiCreatedResponse({ type: ReviewedOffer })
  review(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewOfferDto,
  ) {
    return this.marketplace.review(req.user.sub, id, dto);
  }
}
