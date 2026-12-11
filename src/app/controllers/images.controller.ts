import { StatusCodes } from 'http-status-codes';
import { Controller } from '../../shared/libs/rest/controller.js';
import { RequireUserMiddleware } from '../auth/auth.middleware.js';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';

export class ImagesController extends Controller {
  constructor() {
    super();
    this.addRoute({ method: 'post', path: '/', handler: this.upload, middleware: [new RequireUserMiddleware()] });
  }

  private async upload(): Promise<void> {
    throw new HttpError(StatusCodes.NOT_IMPLEMENTED, 'Загрузка изображений пока недоступна.');
  }
}
