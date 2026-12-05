import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { CameraPresetsService } from './camera-presets.service';
import { CameraPresetList } from './camera-presets.types';

@ApiTags('studio')
@Controller('studio')
export class CameraPresetsController {
  constructor(private readonly presets: CameraPresetsService) {}

  /** GET /studio/models/:modelId/camera-presets?kind=interior - the named views for one model. */
  @Get('models/:modelId/camera-presets')
  @ApiQuery({ name: 'kind', required: false, enum: ['exterior', 'interior'] })
  @ApiOkResponse({ type: CameraPresetList })
  @ApiErrors(400, 404)
  list(
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Query('kind') kind?: 'exterior' | 'interior',
  ): Promise<CameraPresetList> {
    return this.presets.list(modelId, kind);
  }
}
