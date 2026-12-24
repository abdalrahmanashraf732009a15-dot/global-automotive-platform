import { Module } from '@nestjs/common';
import { DbModule } from '../db/db.module';
import {
  PartBrandsController,
  PartCategoriesController,
  PartsController,
} from './parts.controller';
import { PartsService } from './parts.service';

/**
 * The read-only parts catalogue.
 *
 * Read-only is the whole surface: there is no write endpoint here, and nothing in
 * this module changes a row. The publication gate lives in PartsService and every
 * query in it carries the same predicate.
 */
@Module({
  imports: [DbModule],
  controllers: [PartsController, PartBrandsController, PartCategoriesController],
  providers: [PartsService],
})
export class PartsModule {}
