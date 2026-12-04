import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminUsersService } from './admin-users.service';
import { ListUsersQuery, SetRolesDto } from './admin.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  list(@Query() q: ListUsersQuery) {
    return this.users.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getById(id);
  }

  @Patch(':id/roles')
  setRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRolesDto,
    @Req() req: AuthedRequest,
  ) {
    return this.users.setRoles(req.user.sub, id, dto.roles, req.ip ?? '');
  }

  @Post(':id/sessions/revoke')
  @HttpCode(200)
  revokeSessions(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.users.revokeSessions(req.user.sub, id, req.ip ?? '');
  }
}
