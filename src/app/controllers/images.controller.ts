import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { Controller } from '../../shared/libs/rest/controller.js';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';
import { UploadFileMiddleware } from '../../shared/libs/rest/upload-file.middleware.js';
import { UploadStorage } from '../../shared/libs/rest/upload-storage.js';
import { RequireUserMiddleware } from '../auth/auth.middleware.js';

export class ImagesController extends Controller {
  constructor(private readonly uploadStorage: UploadStorage) {
    super();
    this.addRoute({
      method: 'post', path: '/', handler: this.upload,
      middleware: [new RequireUserMiddleware(), new UploadFileMiddleware('image')]
    });
  }

  private async upload(request: Request, response: Response): Promise<void> {
    const file = request.file;
    if (!file) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Файл не передан.');
    }
    const filename = await this.uploadStorage.save(file.buffer, file.mimetype);
    this.created(response, { url: `/upload/${filename}` });
  }
}
