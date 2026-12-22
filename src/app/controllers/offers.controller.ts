import { Request } from 'express';
import { StatusCodes } from 'http-status-codes';
import { Types } from 'mongoose';
import { DocumentExistsMiddleware } from '../../shared/libs/rest/document-exists.middleware.js';
import { Controller } from '../../shared/libs/rest/controller.js';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';
import { ValidateDtoMiddleware } from '../../shared/libs/rest/validate-dto.middleware.js';
import { ValidateObjectIdMiddleware } from '../../shared/libs/rest/validate-object-id.middleware.js';
import { OfferService } from '../../shared/modules/offer/offer-service.interface.js';
import { AuthResponse, PrivateResponse, RequireUserMiddleware } from '../auth/auth.middleware.js';
import { CITY_LOCATIONS } from '../../shared/types/index.js';
import { OfferBody, OfferListQuery, PremiumParams } from './offer-request.dto.js';
import { offerPreview, offerResponse } from './responses.js';

type OfferParams = { offerId: string };

export class OffersController extends Controller {
  constructor(private readonly offers: OfferService) {
    super();
    const offerId = new ValidateObjectIdMiddleware('offerId');
    const offerExists = new DocumentExistsMiddleware(offers, 'offerId', 'Предложение не найдено.');
    const requireUser = new RequireUserMiddleware();
    this.addRoute({
      method: 'get', path: '/', handler: this.index,
      middleware: [new ValidateDtoMiddleware(OfferListQuery, 'query')]
    });
    this.addRoute({
      method: 'post', path: '/', handler: this.create,
      middleware: [requireUser, new ValidateDtoMiddleware(OfferBody)]
    });
    this.addRoute({
      method: 'get', path: '/cities/:city/premium', handler: this.premium,
      middleware: [new ValidateDtoMiddleware(PremiumParams, 'params')]
    });
    this.addRoute({
      method: 'get', path: '/:offerId', handler: this.show,
      middleware: [offerId, offerExists]
    });
    this.addRoute({
      method: 'patch', path: '/:offerId', handler: this.update,
      middleware: [
        requireUser,
        offerId,
        new ValidateDtoMiddleware(OfferBody, 'body', true),
        offerExists
      ]
    });
    this.addRoute({
      method: 'delete', path: '/:offerId', handler: this.delete,
      middleware: [requireUser, offerId, offerExists]
    });
  }

  private async index(request: Request<Record<string, string>, unknown, unknown, OfferListQuery>, response: AuthResponse): Promise<void> {
    const { limit } = request.query;
    const favorites = this.favoriteIds(response);
    this.ok(response, (await this.offers.find(limit)).map((offer) => offerPreview(offer, favorites.has(offer.id))));
  }

  private async premium(request: Request<PremiumParams>, response: AuthResponse): Promise<void> {
    const { city } = request.params;
    const favorites = this.favoriteIds(response);
    this.ok(response, (await this.offers.findPremiumByCity(city)).map((offer) => offerPreview(offer, favorites.has(offer.id))));
  }

  private async show(request: Request<OfferParams>, response: AuthResponse): Promise<void> {
    const offer = await this.findOffer(request.params.offerId);
    this.ok(response, offerResponse(offer, this.favoriteIds(response).has(offer.id)));
  }

  private async create(request: Request<Record<string, string>, unknown, OfferBody>, response: PrivateResponse): Promise<void> {
    const { city, ...body } = request.body;
    const offer = await this.offers.create({ ...body, city: { name: city, location: CITY_LOCATIONS[city] }, author: new Types.ObjectId(response.locals.user.id) });
    this.created(response, offerResponse(await this.findOffer(offer.id), false));
  }

  private async update(request: Request<OfferParams, unknown, Partial<OfferBody>>, response: PrivateResponse): Promise<void> {
    await this.ensureAuthor(request.params.offerId, response.locals.user.id);
    const { city, ...dto } = request.body;
    const offer = await this.offers.updateById(request.params.offerId, {
      ...dto, city: city === undefined ? undefined : { name: city, location: CITY_LOCATIONS[city] }
    });
    if (!offer) {
      throw new HttpError(StatusCodes.NOT_FOUND, 'Предложение не найдено.');
    }
    this.ok(response, offerResponse(offer, this.favoriteIds(response).has(offer.id)));
  }

  private async delete(request: Request<OfferParams>, response: PrivateResponse): Promise<void> {
    await this.ensureAuthor(request.params.offerId, response.locals.user.id);
    if (!await this.offers.deleteById(request.params.offerId)) {
      throw new HttpError(StatusCodes.NOT_FOUND, 'Предложение не найдено.');
    }
    this.noContent(response);
  }

  private favoriteIds(response: AuthResponse): Set<string> {
    return new Set(response.locals.user?.favorites.map((id) => id.toString()));
  }

  private async ensureAuthor(offerId: string, userId: string): Promise<void> {
    if (!await this.offers.isAuthor(offerId, userId)) {
      throw new HttpError(StatusCodes.FORBIDDEN, 'Изменять или удалять предложение может только его автор.');
    }
  }

  private async findOffer(id: string) {
    const offer = await this.offers.findById(id);
    if (!offer) {
      throw new HttpError(StatusCodes.NOT_FOUND, 'Предложение не найдено.');
    }
    return offer;
  }
}
