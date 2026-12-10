import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { DocumentExists } from '../../types/document-exists.interface.js';
import { HttpError } from './exception-filter.js';
import { Middleware } from './middleware.interface.js';

export class DocumentExistsMiddleware implements Middleware {
  constructor(
    private readonly service: DocumentExists,
    private readonly field: string,
    private readonly message: string,
    private readonly source: 'params' | 'body' | 'query' = 'params'
  ) {}

  public async execute(request: Request, _response: Response, next: NextFunction): Promise<void> {
    const id: unknown = request[this.source]?.[this.field];
    if (typeof id !== 'string' || !id) {
      throw new HttpError(StatusCodes.BAD_REQUEST, `Некорректный идентификатор «${this.field}».`);
    }
    if (!await this.service.exists(id)) {
      throw new HttpError(StatusCodes.NOT_FOUND, this.message);
    }
    next();
  }
}
