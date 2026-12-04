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
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AdminUsersService } from './admin-users.service';
import {
  AdminUserDetail,
  AdminUserList,
  ListUsersQuery,
  RevokeSessionsResponse,
  SetRolesDto,
  SetRolesResponse,
} from './admin.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @ApiOkResponse({ type: AdminUserList })
  @ApiErrors(400, 401, 403)
  @Get()
  list(@Query() q: ListUsersQuery) {
    return this.users.list(q);
  }

  @ApiOkResponse({ type: AdminUserDetail })
  @ApiErrors(400, 401, 403, 404)
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getById(id);
  }

  @ApiOkResponse({ type: SetRolesResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch(':id/roles')
  setRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRolesDto,
    @Req() req: AuthedRequest,
  ) {
    return this.users.setRoles(req.user.sub, id, dto.roles, req.ip ?? '');
  }

  @ApiOkResponse({ type: RevokeSessionsResponse })
  @ApiErrors(400, 401, 403, 404)
  @Post(':id/sessions/revoke')
  @HttpCode(200)
  revokeSessions(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.users.revokeSessions(req.user.sub, id, req.ip ?? '');
  }
}
