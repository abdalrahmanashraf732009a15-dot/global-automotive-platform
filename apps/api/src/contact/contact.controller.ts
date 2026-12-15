import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { CONTACT_THROTTLE } from '../config/contact-throttle';
import {
  ContactMessageCreated,
  ContactMessageDetail,
  CreateContactMessageDto,
  UpdateContactStatusDto,
} from './contact.dto';
import { ContactService } from './contact.service';

@ApiTags('contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  /** The public form on /contact. No account needed; the rate limit is per client. */
  @Post()
  @Throttle({ default: CONTACT_THROTTLE })
  @ApiCreatedResponse({ type: ContactMessageCreated })
  @ApiErrors(400, 429)
  create(@Body() dto: CreateContactMessageDto): Promise<ContactMessageCreated> {
    return this.contact.create(dto);
  }

  /** Reading a message back is staff work: it carries the sender's address and words. */
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOkResponse({ type: ContactMessageDetail })
  @ApiErrors(400, 401, 403, 404)
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<ContactMessageDetail> {
    const message = await this.contact.findById(id);
    if (!message)
      throw new NotFoundException({
        code: 'CONTACT_MESSAGE_NOT_FOUND',
        message: 'Contact message not found',
      });
    return message;
  }

  /** Picking a message up and closing it are the same route: the state changes, the
   *  API records who changed it and when. */
  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOkResponse({ type: ContactMessageDetail })
  @ApiErrors(400, 401, 403, 404)
  async setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactStatusDto,
    @Req() req: AuthedRequest,
  ): Promise<ContactMessageDetail> {
    const message = await this.contact.setStatus(id, dto.status, req.user.sub);
    if (!message)
      throw new NotFoundException({
        code: 'CONTACT_MESSAGE_NOT_FOUND',
        message: 'Contact message not found',
      });
    return message;
  }
}
