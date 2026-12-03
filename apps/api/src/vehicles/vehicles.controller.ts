import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleDetail, VehicleList } from './vehicle.types';
import { VehiclesService } from './vehicles.service';

@ApiTags('vehicles')
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  @ApiOkResponse({ type: VehicleList })
  list(@Query() q: ListVehiclesDto): Promise<VehicleList> {
    return this.vehicles.list(q);
  }

  @Get(':id')
  @ApiOkResponse({ type: VehicleDetail })
  @ApiNotFoundResponse({ description: 'code VEHICLE_NOT_FOUND' })
  one(@Param('id', ParseUUIDPipe) id: string): Promise<VehicleDetail> {
    return this.vehicles.one(id);
  }
}
