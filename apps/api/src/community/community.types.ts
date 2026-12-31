import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Response shapes for community and newsletter, exactly as the service returns them. */

export class CommunityPost {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true }) body!: string | null;
  @ApiProperty({ type: String, nullable: true }) image_url!: string | null;
  @ApiProperty({ type: String, nullable: true }) image_alt!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'uuid' }) user_id!: string;
  @ApiProperty() like_count!: number;
  @ApiProperty() comment_count!: number;
  /* Community-viewer surface only (branch review): absent while it is closed. */
  @ApiPropertyOptional({ type: String, nullable: true }) author_name?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) author_handle?: string | null;
  @ApiPropertyOptional() viewer_mine?: boolean;
  @ApiPropertyOptional() viewer_liked?: boolean;
  @ApiPropertyOptional() viewer_saved?: boolean;
  @ApiPropertyOptional() viewer_reported?: boolean;
}

export class CommunityFeed {
  @ApiProperty({ type: CommunityPost, isArray: true }) items!: CommunityPost[];
  @ApiProperty() total!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() offset!: number;
  @ApiProperty() hasMore!: boolean;
}

export class CreatedPost {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true }) body!: string | null;
  @ApiProperty({ type: String, nullable: true }) image_url!: string | null;
  @ApiProperty({ type: String, nullable: true }) image_alt!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty() heldForReview!: boolean;
  @ApiProperty({ type: [String] }) spamReasons!: string[];
}

export class LikedPost {
  @ApiProperty() liked!: boolean;
  @ApiProperty() likeCount!: number;
}

export class CommunityComment {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) user_id!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) author_name?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) author_handle?: string | null;
  @ApiPropertyOptional() viewer_mine?: boolean;
}

export class CreatedComment {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() body!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty() heldForReview!: boolean;
  @ApiProperty({ type: [String] }) spamReasons!: string[];
}

export class SavedPost {
  @ApiProperty() saved!: boolean;
}

export class ReportedPost {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
}

export class DeletedPost {
  @ApiProperty() deleted!: boolean;
}

export class NewsletterSubscription {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() status!: string;
}

export class NewsletterUnsubscribed {
  @ApiProperty() unsubscribed!: boolean;
}
