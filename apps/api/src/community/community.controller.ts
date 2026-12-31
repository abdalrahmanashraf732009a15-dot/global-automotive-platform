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
import { ApiTags } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CommunityService } from './community.service';

class CreatePostDto {
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @IsOptional()
  @Matches(/^(\/community\/photos\/community\/[\w-]+\/[\w.-]+\.(jpg|png|webp)|https?:\/\/\S+)$/)
  @MaxLength(1000)
  imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(300) imageAlt?: string;
}
class CommentDto {
  @IsString() @MinLength(1) @MaxLength(1000) body!: string;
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
  feed(
    @Query('sort') sort?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.community.feed(
      sort === 'top' ? 'top' : 'new',
      Number(limit ?? 30),
      Number(offset ?? 0),
    );
  }
  @Post('posts')
  @UseGuards(JwtAuthGuard)
  create(@Req() req: AuthedRequest, @Body() dto: CreatePostDto) {
    return this.community.create(req.user.sub, dto.body, dto.imageUrl, dto.imageAlt);
  }
  @Post('posts/:id/like')
  @UseGuards(JwtAuthGuard)
  like(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.like(req.user.sub, id);
  }
  @Get('posts/:id/comments') comments(@Param('id', ParseUUIDPipe) id: string) {
    return this.community.comments(id);
  }
  @Post('posts/:id/comments')
  @UseGuards(JwtAuthGuard)
  comment(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommentDto,
  ) {
    return this.community.comment(req.user.sub, id, dto.body);
  }
  @Post('posts/:id/save')
  @UseGuards(JwtAuthGuard)
  save(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.save(req.user.sub, id);
  }
  @Post('posts/:id/report')
  @UseGuards(JwtAuthGuard)
  report(
    @Req() req: AuthedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportDto,
  ) {
    return this.community.report(req.user.sub, id, dto.reason);
  }
  @Delete('posts/:id')
  @UseGuards(JwtAuthGuard)
  remove(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.remove(req.user.sub, id);
  }
}

@ApiTags('newsletter')
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly community: CommunityService) {}
  @Post('subscribe') subscribe(@Body() dto: NewsletterDto) {
    return this.community.subscribe(dto.email, dto.locale);
  }
  @Post('unsubscribe') unsubscribe(@Body() dto: NewsletterDto) {
    return this.community.unsubscribe(dto.email);
  }
}
