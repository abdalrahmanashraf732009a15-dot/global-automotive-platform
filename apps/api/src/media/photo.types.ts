import { ApiProperty } from '@nestjs/swagger';

/** Response shapes shared by the part-photo and community-photo uploads. */

export class UploadedPhoto {
  @ApiProperty() url!: string;
  @ApiProperty() key!: string;
}

export class DeletedPhoto {
  @ApiProperty() deleted!: boolean;
  @ApiProperty() key!: string;
  @ApiProperty() detached!: number;
}
