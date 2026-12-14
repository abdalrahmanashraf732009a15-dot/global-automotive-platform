import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { AccountRecord, CreateAccountDto } from './accounts.dto';
import { AccountsService } from './accounts.service';

/**
 * Account identities (0014 user_accounts).
 *
 * Both routes are staff-only on purpose. The owner's stage-1 scope keeps
 * registration closed, so nothing here lets a visitor create an account for
 * themselves; opening public sign-up is a product decision, and when it is made it
 * is a change to this guard plus its own rate limit, not a side effect of this file.
 */
@ApiTags('accounts')
@ApiBearerAuth()
@Controller('accounts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post()
  @ApiCreatedResponse({ type: AccountRecord })
  @ApiErrors(400, 401, 403, 409)
  create(@Body() dto: CreateAccountDto): Promise<AccountRecord> {
    return this.accounts.create(dto);
  }

  @Get(':id')
  @ApiOkResponse({ type: AccountRecord })
  @ApiErrors(400, 401, 403, 404)
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<AccountRecord> {
    const account = await this.accounts.findById(id);
    if (!account)
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Account not found' });
    return account;
  }
}
