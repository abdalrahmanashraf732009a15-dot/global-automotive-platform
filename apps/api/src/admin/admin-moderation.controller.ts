import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminModerationService } from './admin-moderation.service';
import { ModerationActionDto, ModerationListQuery } from './admin.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/moderation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
export class AdminModerationController {
  constructor(private readonly moderation: AdminModerationService) {}

  @Get('items')
  list(@Query() q: ModerationListQuery) {
    return this.moderation.list(q);
  }

  @Patch('items/:type/:id')
  setStatus(
    @Param('type') type: 'post' | 'comment',
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerationActionDto,
    @Req() req: AuthedRequest,
  ) {
    if (type !== 'post' && type !== 'comment')
      throw new BadRequestException({
        code: 'INVALID_TYPE',
        message: 'type must be "post" or "comment"',
      });
    return this.moderation.setStatus(req.user.sub, type, id, dto.status, dto.reason, req.ip ?? '');
  }
}
