import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { DocumentExistsMiddleware } from '../../shared/libs/rest/document-exists.middleware.js';
import { Controller } from '../../shared/libs/rest/controller.js';
import { ValidateDtoMiddleware } from '../../shared/libs/rest/validate-dto.middleware.js';
import { ValidateObjectIdMiddleware } from '../../shared/libs/rest/validate-object-id.middleware.js';
import { CommentService } from '../../shared/modules/comment/comment-service.interface.js';
import { OfferService } from '../../shared/modules/offer/offer-service.interface.js';
import { PrivateResponse, RequireUserMiddleware } from '../auth/auth.middleware.js';
import { CreateCommentBody } from './comment-request.dto.js';
import { commentResponse } from './responses.js';

type OfferParams = { offerId: string };

export class CommentsController extends Controller {
  constructor(private readonly comments: CommentService, offers: OfferService) {
    super();
    const path = '/:offerId/comments';
    const offerId = new ValidateObjectIdMiddleware('offerId');
    const offerExists = new DocumentExistsMiddleware(offers, 'offerId', 'Предложение не найдено.');
    const requireUser = new RequireUserMiddleware();
    this.addRoute({
      method: 'get', path, handler: this.index,
      middleware: [offerId, offerExists]
    });
    this.addRoute({
      method: 'post', path, handler: this.create,
      middleware: [
        requireUser,
        offerId,
        new ValidateDtoMiddleware(CreateCommentBody),
        offerExists
      ]
    });
  }

  private async index(request: Request<OfferParams>, response: Response): Promise<void> {
    const { offerId } = request.params;
    this.ok(response, (await this.comments.findByOfferId(offerId)).map(commentResponse));
  }

  private async create(request: Request<OfferParams, unknown, CreateCommentBody>, response: PrivateResponse): Promise<void> {
    const { offerId } = request.params;
    const { text, rating } = request.body;
    const comment = await this.comments.create({ text, rating, offer: new Types.ObjectId(offerId), author: new Types.ObjectId(response.locals.user.id) });
    this.created(response, commentResponse(comment));
  }
}
