import { Request } from 'express';
import { StatusCodes } from 'http-status-codes';
import { DocumentExistsMiddleware } from '../../shared/libs/rest/document-exists.middleware.js';
import { Controller } from '../../shared/libs/rest/controller.js';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';
import { PrivateResponse, RequireUserMiddleware } from '../auth/auth.middleware.js';
import { ValidateObjectIdMiddleware } from '../../shared/libs/rest/validate-object-id.middleware.js';
import { OfferService } from '../../shared/modules/offer/offer-service.interface.js';
import { UserService } from '../../shared/modules/user/user-service.interface.js';
import { offerPreview, offerResponse } from './responses.js';

type FavoriteOfferRequest = Request<{ offerId: string }>;

export class FavoritesController extends Controller {
  constructor(private readonly offers: OfferService, private readonly users: UserService) {
    super();
    const requireUser = new RequireUserMiddleware();
    const offerId = new ValidateObjectIdMiddleware('offerId');
    const offerExists = new DocumentExistsMiddleware(offers, 'offerId', 'Предложение не найдено.');
    this.addRoute({
      method: 'get', path: '/', handler: this.index,
      middleware: [requireUser]
    });
    this.addRoute({
      method: 'post', path: '/:offerId', handler: this.create,
      middleware: [requireUser, offerId, offerExists]
    });
    this.addRoute({
      method: 'delete', path: '/:offerId', handler: this.delete,
      middleware: [requireUser, offerId, offerExists]
    });
  }

  private async index(_request: Request, response: PrivateResponse): Promise<void> {
    const { id: userId } = response.locals.user;
    this.ok(response, (await this.offers.findFavorites(userId)).map((offer) => offerPreview(offer, true)));
  }

  private async create(request: FavoriteOfferRequest, response: PrivateResponse): Promise<void> {
    await this.change(request, response, true);
  }

  private async delete(request: FavoriteOfferRequest, response: PrivateResponse): Promise<void> {
    await this.change(request, response, false);
  }

  private async change(request: FavoriteOfferRequest, response: PrivateResponse, favorite: boolean): Promise<void> {
    const { offerId } = request.params;
    const { id: userId } = response.locals.user;
    const offer = await this.offers.findById(offerId);
    if (!offer) {
      throw new HttpError(StatusCodes.NOT_FOUND, 'Предложение не найдено.');
    }
    const user = favorite
      ? await this.users.addToFavorites(userId, offerId)
      : await this.users.removeFromFavorites(userId, offerId);
    if (!user) {
      throw new HttpError(StatusCodes.NOT_FOUND, 'Пользователь не найден.');
    }
    this.ok(response, offerResponse(offer, favorite));
  }
}
