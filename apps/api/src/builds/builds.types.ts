import { ApiProperty } from '@nestjs/swagger';

/** One slot's worth of an A-B comparison, exactly as compare_builds returns it. */
export class BuildComparisonRow {
  @ApiProperty({ format: 'uuid' }) slotId!: string;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  optionA!: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  optionB!: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  materialA!: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  materialB!: string | null;
  @ApiProperty({ enum: ['same', 'changed', 'only_in_a', 'only_in_b'] })
  state!: 'same' | 'changed' | 'only_in_a' | 'only_in_b';
}

export class BuildComparison {
  @ApiProperty({ format: 'uuid' }) buildA!: string;
  @ApiProperty({ format: 'uuid' }) buildB!: string;
  @ApiProperty({ type: BuildComparisonRow, isArray: true })
  rows!: BuildComparisonRow[];
  @ApiProperty({ description: 'Slots whose stored values differ between the two builds' })
  changedCount!: number;
}
