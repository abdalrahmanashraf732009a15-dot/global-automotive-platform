import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { Cacheable } from '../common/public-cache';
import { ConversionResult, ConvertQueryDto, CurrencyList } from './currency.dto';
import { CurrencyService } from './currency.service';

@ApiTags('currencies')
@Controller('currencies')
export class CurrencyController {
  constructor(private readonly currency: CurrencyService) {}

  /* Cached for a minute: the set of currencies changes when a migration adds a
     market, not per request. */
  @Get()
  @Cacheable(60)
  @ApiOkResponse({ type: CurrencyList })
  async list(): Promise<CurrencyList> {
    return { currencies: await this.currency.list() };
  }

  /* Not cached beyond the interceptor's short TTL and keyed by the full URL: the
     answer depends on the amount and the pair, and the newest rate wins. */
  @Get('convert')
  @Cacheable(60)
  @ApiOkResponse({ type: ConversionResult })
  @ApiErrors(400, 404)
  convert(@Query() q: ConvertQueryDto): Promise<ConversionResult> {
    return this.currency.convert(q.amount, q.from, q.to);
  }
}
