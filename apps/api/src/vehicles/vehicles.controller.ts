import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { Cacheable } from '../common/public-cache';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleDetail, VehicleList } from './vehicle.types';
import { VehiclesService } from './vehicles.service';

@ApiTags('vehicles')
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  @Cacheable(30)
  @ApiOkResponse({ type: VehicleList })
  @ApiErrors(400)
  list(@Query() q: ListVehiclesDto): Promise<VehicleList> {
    return this.vehicles.list(q);
  }

  @Get(':id')
  @Cacheable(30)
  @ApiOkResponse({ type: VehicleDetail })
  @ApiErrors(400, 404)
  one(@Param('id', ParseUUIDPipe) id: string): Promise<VehicleDetail> {
    return this.vehicles.one(id);
  }
}
