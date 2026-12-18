import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

/* DbModule is global (see ../db/db.module.ts), so the service gets its pool
   without importing anything. */
@Module({ controllers: [SearchController], providers: [SearchService] })
export class SearchModule {}
