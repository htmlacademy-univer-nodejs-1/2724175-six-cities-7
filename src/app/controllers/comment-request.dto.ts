import { IsInt, Length, Matches, Max, Min } from 'class-validator';
import { COMMENT_RATING } from '../../shared/constants/offer-limits.js';

export class CreateCommentBody {
  @Length(5, 1024)
  @Matches(/\S/)
  public text!: string;

  @IsInt()
  @Min(COMMENT_RATING.min)
  @Max(COMMENT_RATING.max)
  public rating!: number;
}
