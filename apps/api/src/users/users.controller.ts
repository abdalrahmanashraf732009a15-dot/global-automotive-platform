import { Controller, Get, NotFoundException, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';

class MeResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: [String] }) roles!: string[];
  @ApiProperty({ type: String, nullable: true }) localeCode!: string | null;
}

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: MeResponse })
  @ApiErrors(401, 404)
  async me(@Req() req: AuthedRequest): Promise<MeResponse> {
    const user = await this.users.findById(req.user.sub);
    if (!user || user.status !== 'active')
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    return {
      id: user.id,
      email: user.email,
      roles: await this.users.rolesOf(user.id),
      localeCode: user.localeCode,
    };
  }
}
