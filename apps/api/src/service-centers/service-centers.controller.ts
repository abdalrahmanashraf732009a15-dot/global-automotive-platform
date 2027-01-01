import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ServiceCentersService } from './service-centers.service';
import { ServiceCenterList } from './service-centers.types';
@ApiTags('service-centers')
@Controller('service-centers')
export class ServiceCentersController {
  constructor(private readonly service: ServiceCentersService) {}
  @Get()
  @ApiOkResponse({ type: ServiceCenterList })
  @ApiOperation({
    summary:
      'List non-placeholder service centres with hours, services, badges and explicit verification status',
  })
  @ApiQuery({ name: 'market', required: false })
  @ApiQuery({ name: 'city', required: false })
  list(@Query('market') market?: string, @Query('city') city?: string) {
    return this.service.list({ market, city });
  }
}
