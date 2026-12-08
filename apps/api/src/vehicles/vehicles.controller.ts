import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleBrandList, VehicleDetail, VehicleList, VehicleMarketList } from './vehicle.types';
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

  /** Declared before :id on purpose: Express matches in declaration order, and a ParseUUID
   *  pipe on :id would otherwise answer 400 for the word "markets". */
  @Get('markets')
  @ApiOkResponse({ type: VehicleMarketList })
  markets(): Promise<VehicleMarketList> {
    return this.vehicles.markets();
  }

  /** Before :id for the same reason as markets. */
  @Get('brands')
  @ApiOkResponse({ type: VehicleBrandList })
  brands(): Promise<VehicleBrandList> {
    return this.vehicles.brands();
  }

  @Get(':id')
  @ApiOkResponse({ type: VehicleDetail })
  @ApiErrors(400, 404)
  one(@Param('id', ParseUUIDPipe) id: string): Promise<VehicleDetail> {
    return this.vehicles.one(id);
  }
}
