import { ApiProperty } from '@nestjs/swagger';

/**
 * A named camera position stored for one 3D model. The studio offers these as
 * buttons instead of a single fixed orbit camera, and the interior ones are what
 * make the cabin inspectable at all.
 */
export class CameraPreset {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'interior_driver' }) code!: string;
  @ApiProperty({ enum: ['exterior', 'interior'] }) kind!: 'exterior' | 'interior';
  @ApiProperty({ type: Number, isArray: true, description: '[x, y, z] in metres' })
  position!: number[];
  @ApiProperty({ type: Number, isArray: true, description: '[x, y, z] in metres' })
  target!: number[];
  @ApiProperty({ example: 40 }) fov!: number;
  @ApiProperty() sortOrder!: number;
}

export class CameraPresetList {
  @ApiProperty({ format: 'uuid' }) modelId!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'interior',
    description: 'The kind filter that was applied. Null when the list is not filtered.',
  })
  kind!: 'exterior' | 'interior' | null;
  @ApiProperty({ type: CameraPreset, isArray: true }) items!: CameraPreset[];
  @ApiProperty({ description: 'Number of interior presets in this list' })
  interiorCount!: number;
}
