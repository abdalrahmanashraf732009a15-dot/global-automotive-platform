import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import { MaybeAuthedRequest, OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { requireSurfaceOpen } from '../config/surface-flags';
import { CommunityService } from './community.service';
import {
  CommunityComment,
  CommunityFeed,
  CommunityPost,
  CreatedComment,
  CreatedPost,
  DeletedPost,
  LikedPost,
  NewsletterSubscription,
  ReportedPost,
  SavedPost,
} from './community.types';

class CreatePostDto {
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @IsOptional()
  @Matches(/^(\/community\/photos\/community\/[\w-]+\/[\w.-]+\.(jpg|png|webp)|https?:\/\/\S+)$/)
  @MaxLength(1000)
  imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(300) imageAlt?: string;
  /* Idempotency: a client-generated UUID that becomes the post id.
     Same owner + same content replays the existing post; a different
     owner/content under the same id is a 409. Absent = as before. */
  @IsOptional() @IsUUID() clientId?: string;
}
class CommentDto {
  @IsString() @MinLength(1) @MaxLength(1000) body!: string;
  @IsOptional() @IsUUID() clientId?: string;
}
class ReportDto {
  @IsString() @MinLength(1) @MaxLength(200) reason!: string;
}
class NewsletterDto {
  @IsEmail() @MaxLength(320) email!: string;
  @IsOptional() @IsIn(['ar', 'en']) locale?: string;
}

@ApiTags('community')
@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}
  @Get('posts')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOkResponse({ type: CommunityFeed })
  feed(
    @Req() req: MaybeAuthedRequest,
    @Query('sort') sort?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.community.feed(
      sort === 'top' ? 'top' : 'new',
      Number(limit ?? 30),
      Number(offset ?? 0),
      req.user?.sub,
    );
  }
  @Get('posts/:id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOkResponse({ type: CommunityPost })
  post(@Req() req: MaybeAuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.post(id, req.user?.sub);
  }
  @Post('posts')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: CreatedPost })
  create(@Req() req: AuthedRequest, @Body() dto: CreatePostDto) {
    return this.community.create(req.user.sub, dto.body, dto.imageUrl, dto.imageAlt, dto.clientId);
  }
  @Post('posts/:id/like')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: LikedPost })
  like(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.like(req.user.sub, id);
  }
  @Get('posts/:id/comments')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOkResponse({ type: CommunityComment, isArray: true })
  comments(@Req() req: MaybeAuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.comments(id, req.user?.sub);
  }
  @Post('posts/:id/comments')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: CreatedComment })
  comment(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommentDto,
  ) {
    return this.community.comment(req.user.sub, id, dto.body, dto.clientId);
  }
  @Post('posts/:id/save')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: SavedPost })
  save(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.save(req.user.sub, id);
  }
  /* Undoing a like/save belongs to the community-viewer surface: an
     expanded-launch surface, closed by default and opened only explicitly.
     Liking/saving themselves stay as they always were. */
  @Delete('posts/:id/like')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: LikedPost })
  unlike(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    requireSurfaceOpen('communityViewer');
    return this.community.unlike(req.user.sub, id);
  }
  @Delete('posts/:id/save')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: SavedPost })
  unsave(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    requireSurfaceOpen('communityViewer');
    return this.community.unsave(req.user.sub, id);
  }
  @Post('posts/:id/report')
  @UseGuards(JwtAuthGuard)
  @ApiCreatedResponse({ type: ReportedPost })
  report(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportDto,
  ) {
    return this.community.report(req.user.sub, id, dto.reason);
  }
  @Delete('posts/:id')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: DeletedPost })
  remove(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.remove(req.user.sub, id);
  }
}

@ApiTags('newsletter')
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly community: CommunityService) {}
  @Post('subscribe')
  @ApiCreatedResponse({ type: NewsletterSubscription })
  subscribe(@Body() dto: NewsletterDto) {
    return this.community.subscribe(dto.email, dto.locale);
  }
  /* No success response exists yet: without a signed link there is no
     ownership proof, so every call is refused 403 (see the service). */
  @Post('unsubscribe')
  @ApiErrors(403)
  unsubscribe(@Body() dto: NewsletterDto) {
    return this.community.unsubscribe(dto.email);
  }
}
