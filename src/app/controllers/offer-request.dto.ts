import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize, ArrayUnique, ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsEnum, IsIn, IsInt,
  IsNumber, IsObject, Length, Matches, Max, Min, ValidateBy, ValidateIf, ValidateNested, ValidationOptions
} from 'class-validator';
import { OFFER_LIMITS } from '../../shared/constants/offer-limits.js';
import { isOfferImage } from '../../shared/helpers/image-reference.js';
import { Amenity, CITY_LOCATIONS, CityName, HousingType } from '../../shared/types/index.js';

const cities = Object.keys(CITY_LOCATIONS);

function IsOfferImage(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy({ name: 'isOfferImage', validator: { validate: isOfferImage } }, options);
}

class LocationDto {
  @IsDefined()
  @IsNumber()
  @Min(OFFER_LIMITS.latitude.min)
  @Max(OFFER_LIMITS.latitude.max)
  public latitude!: number;

  @IsDefined()
  @IsNumber()
  @Min(OFFER_LIMITS.longitude.min)
  @Max(OFFER_LIMITS.longitude.max)
  public longitude!: number;
}

export class OfferBody {
  @Length(OFFER_LIMITS.title.min, OFFER_LIMITS.title.max)
  @Matches(/\S/)
  public title!: string;

  @Length(OFFER_LIMITS.description.min, OFFER_LIMITS.description.max)
  @Matches(/\S/)
  public description!: string;

  @IsIn(cities)
  public city!: CityName;

  @IsOfferImage()
  public previewImage!: string;

  @IsArray()
  @ArrayMinSize(OFFER_LIMITS.imagesCount)
  @ArrayMaxSize(OFFER_LIMITS.imagesCount)
  @IsOfferImage({ each: true })
  public images!: string[];

  @IsBoolean()
  public isPremium!: boolean;

  @IsEnum(HousingType)
  public housingType!: HousingType;

  @IsInt()
  @Min(OFFER_LIMITS.rooms.min)
  @Max(OFFER_LIMITS.rooms.max)
  public roomsCount!: number;

  @IsInt()
  @Min(OFFER_LIMITS.guests.min)
  @Max(OFFER_LIMITS.guests.max)
  public guestsCount!: number;

  @IsInt()
  @Min(OFFER_LIMITS.price.min, { context: { publicMessage: `Минимальная цена — ${OFFER_LIMITS.price.min}.` } })
  @Max(OFFER_LIMITS.price.max, { context: { publicMessage: `Максимальная цена — ${OFFER_LIMITS.price.max}.` } })
  public price!: number;

  @IsArray()
  @ArrayMinSize(1, { context: { publicMessage: 'Выберите хотя бы одно удобство.' } })
  @ArrayUnique()
  @IsEnum(Amenity, { each: true })
  public amenities!: Amenity[];

  @IsObject()
  @ValidateNested()
  @Type(() => LocationDto)
  public location!: LocationDto;
}

export class OfferListQuery {
  @ValidateIf((_query: object, value: unknown) => value !== undefined)
  @Transform(({ value }) => typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  public limit?: number;
}

export class PremiumParams {
  @IsIn(cities)
  public city!: CityName;
}
