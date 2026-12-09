import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleDetail, VehicleFacets, VehicleList } from './vehicle.types';
import { VehiclesService } from './vehicles.service';

@ApiTags('vehicles')
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  @ApiOkResponse({ type: VehicleList })
  @ApiErrors(400)
  list(@Query() q: ListVehiclesDto): Promise<VehicleList> {
    return this.vehicles.list(q);
  }

  /** Before ':id' on purpose: a UUID pipe would reject "facets" with a 400. */
  @Get('facets')
  @ApiOkResponse({ type: VehicleFacets })
  facets(): Promise<VehicleFacets> {
    return this.vehicles.facets();
  }

  @Get(':id')
  @ApiOkResponse({ type: VehicleDetail })
  @ApiErrors(400, 404)
  one(@Param('id', ParseUUIDPipe) id: string): Promise<VehicleDetail> {
    return this.vehicles.one(id);
  }
}
