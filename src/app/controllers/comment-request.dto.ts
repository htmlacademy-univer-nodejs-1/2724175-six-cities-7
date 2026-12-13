import { IsInt, Length, Matches, Max, Min } from 'class-validator';
import { OFFER_LIMITS } from '../../shared/constants/offer-limits.js';

export class CreateCommentBody {
  @Length(5, 1024)
  @Matches(/\S/)
  public text!: string;

  @IsInt()
  @Min(OFFER_LIMITS.rating.min)
  @Max(OFFER_LIMITS.rating.max)
  public rating!: number;
}
