import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import { requireSurfaceOpen } from '../config/surface-flags';
import { GarageOverview, GarageService, GarageVehicle } from './garage.service';

class GarageVehicleResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) vehicleConfigurationId!: string;
  @ApiProperty() make!: string;
  @ApiProperty() model!: string;
  @ApiProperty({ type: String, nullable: true }) trim!: string | null;
  @ApiProperty({ type: Number, nullable: true }) year!: number | null;
  @ApiProperty({ type: String, nullable: true }) nickname!: string | null;
  @ApiProperty({ type: String, nullable: true }) colorName!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty() isPublic!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
}

class GarageBuildResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() visibility!: string;
  @ApiProperty({ format: 'uuid' }) vehicleConfigurationId!: string;
  @ApiProperty() updatedAt!: string;
}

class GarageCounts {
  @ApiProperty() vehicles!: number;
  @ApiProperty() builds!: number;
  @ApiProperty() favorites!: number;
  @ApiProperty() communitySaves!: number;
}

class GarageActivity {
  @ApiProperty({ enum: ['vehicle', 'build'] }) kind!: string;
  @ApiProperty() label!: string;
  @ApiProperty() at!: string;
}

class GarageOverviewResponse {
  @ApiProperty({ type: [GarageVehicleResponse] }) vehicles!: GarageVehicleResponse[];
  @ApiProperty({ type: [GarageBuildResponse] }) builds!: GarageBuildResponse[];
  @ApiProperty({ type: GarageCounts }) counts!: GarageCounts;
  @ApiProperty({ type: [GarageActivity] }) activity!: GarageActivity[];
}

class AddGarageVehicleDto {
  @ApiProperty({ format: 'uuid', description: 'A vehicle_configuration id from GET /vehicles' })
  @IsUUID()
  vehicleConfigurationId!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @ValidateIf((o: AddGarageVehicleDto) => o.nickname !== null)
  @IsString()
  @MaxLength(80)
  nickname?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60 })
  @IsOptional()
  @ValidateIf((o: AddGarageVehicleDto) => o.colorName !== null)
  @IsString()
  @MaxLength(60)
  colorName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @ValidateIf((o: AddGarageVehicleDto) => o.notes !== null)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

class UpdateGarageVehicleDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @ValidateIf((o: UpdateGarageVehicleDto) => o.nickname !== null)
  @IsString()
  @MaxLength(80)
  nickname?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60 })
  @IsOptional()
  @ValidateIf((o: UpdateGarageVehicleDto) => o.colorName !== null)
  @IsString()
  @MaxLength(60)
  colorName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @ValidateIf((o: UpdateGarageVehicleDto) => o.notes !== null)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

class DeletedResponse {
  @ApiProperty() deleted!: boolean;
}

/**
 * My Garage. Behind the garage surface flag: built for branch review,
 * hard-closed in production until the merge/publish decision (see
 * config/surface-flags.ts). Every route is the caller's own garage only.
 */
@ApiTags('garage')
@ApiBearerAuth()
@Controller('garage')
@UseGuards(JwtAuthGuard)
export class GarageController {
  constructor(private readonly garage: GarageService) {}

  @Get()
  @ApiOkResponse({ type: GarageOverviewResponse })
  @ApiErrors(401, 403)
  overview(@Req() req: AuthedRequest): Promise<GarageOverview> {
    requireSurfaceOpen('garage');
    return this.garage.overview(req.user.sub);
  }

  @Post('vehicles')
  @ApiCreatedResponse({ type: GarageVehicleResponse })
  @ApiErrors(400, 401, 403, 404)
  add(@Req() req: AuthedRequest, @Body() dto: AddGarageVehicleDto): Promise<GarageVehicle> {
    requireSurfaceOpen('garage');
    return this.garage.add(req.user.sub, dto);
  }

  @Patch('vehicles/:id')
  @ApiOkResponse({ type: GarageVehicleResponse })
  @ApiErrors(400, 401, 403, 404)
  update(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGarageVehicleDto,
  ): Promise<GarageVehicle> {
    requireSurfaceOpen('garage');
    return this.garage.update(req.user.sub, id, dto);
  }

  @Delete('vehicles/:id')
  @ApiOkResponse({ type: DeletedResponse })
  @ApiErrors(400, 401, 403, 404)
  remove(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ deleted: boolean }> {
    requireSurfaceOpen('garage');
    return this.garage.remove(req.user.sub, id);
  }
}
