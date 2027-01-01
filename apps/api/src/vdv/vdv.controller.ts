import {
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { ApiErrors } from '../common/error-response';
import { VerificationAuditEntry, VerificationStatusResponse } from './vdv.dto';
import { VdvService } from './vdv.service';

@ApiTags('vdv')
@ApiBearerAuth()
@Controller('vdv')
@UseGuards(JwtAuthGuard)
@ApiParam({ name: 'id', type: String, format: 'uuid' })
export class VdvController {
  constructor(@Inject(VdvService) private readonly vdv: VdvService) {}

  @Get('configurations/:id')
  @ApiErrors(400, 401, 404)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: VerificationStatusResponse })
  getStatus(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.vdv.getStatus(
      id,
      req.user.roles.includes('admin') || req.user.roles.includes('moderator'),
    );
  }

  @Get('configurations/:id/audit')
  @ApiErrors(400, 401, 403, 404)
  @UseGuards(RolesGuard)
  @Roles('admin', 'moderator')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: [VerificationAuditEntry] })
  getAudit(@Param('id', ParseUUIDPipe) id: string) {
    return this.vdv.getAuditTrail(id);
  }
}
