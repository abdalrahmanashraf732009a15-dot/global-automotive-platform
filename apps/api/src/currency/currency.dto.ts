import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, Matches, Min } from 'class-validator';

/** A three-letter ISO-style code, e.g. EGP. Case is normalised by the service. */
const CODE = /^[A-Za-z]{3}$/;

export class ConvertQueryDto {
  @ApiProperty({ example: 100, description: 'Amount in the source currency' })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  amount!: number;

  @ApiProperty({ example: 'EGP' })
  @Matches(CODE, { message: 'from must be a three-letter currency code, e.g. EGP' })
  from!: string;

  @ApiProperty({ example: 'SAR' })
  @Matches(CODE, { message: 'to must be a three-letter currency code, e.g. SAR' })
  to!: string;
}

export class CurrencyItem {
  @ApiProperty({ example: 'EGP' }) code!: string;
  @ApiProperty({ example: 'Egyptian Pound' }) nameEn!: string;
  @ApiProperty({ example: 'جنيه مصري' }) nameAr!: string;
  @ApiProperty({ example: 'ج.م' }) symbol!: string;
  @ApiProperty({ example: 2, description: 'Digits after the decimal point' })
  decimalPlaces!: number;
}

export class CurrencyList {
  @ApiProperty({ type: [CurrencyItem] }) currencies!: CurrencyItem[];
}

export class ConversionResult {
  @ApiProperty({
    example: 6.93,
    description: 'The converted amount, rounded to the target currency decimal places',
  })
  amount!: number;
  @ApiProperty({ example: 100, description: 'The amount as it was given' }) originalAmount!: number;
  @ApiProperty({ example: 'EGP' }) from!: string;
  @ApiProperty({ example: 'SAR' }) to!: string;
  @ApiProperty({ example: 0.069321, description: 'Units of `to` per one unit of `from`' })
  rate!: number;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-12-14T00:02:31.000Z',
    description: 'When the source published the rate. Null when from and to are the same.',
  })
  rateFetchedAt!: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'open.er-api.com',
    description: 'Where the rate came from. Null when from and to are the same.',
  })
  rateSource!: string | null;
}
