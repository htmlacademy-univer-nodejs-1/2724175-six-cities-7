import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';
import { Middleware } from '../../shared/libs/rest/middleware.interface.js';
import { UserService } from '../../shared/modules/user/user-service.interface.js';
import { UserDocument } from '../../shared/modules/user/user.model.js';
import { AccessToken } from './access-token.js';

export type AuthResponse = Response<unknown, { user?: UserDocument }>;
export type PrivateResponse = Response<unknown, { user: UserDocument }>;

export class IdentifyUserMiddleware implements Middleware {
  constructor(private readonly tokens: AccessToken, private readonly users: UserService) {}

  public async execute(request: Request, response: AuthResponse, next: NextFunction): Promise<void> {
    const token = /^Bearer +([^\s,]+)$/i.exec(request.get('authorization') ?? '')?.[1];
    const userId = token && await this.tokens.verify(token);
    if (userId) {
      response.locals.user = await this.users.findById(userId) ?? undefined;
    }
    next();
  }
}

export class RequireGuestMiddleware implements Middleware {
  public execute(_request: Request, response: AuthResponse, next: NextFunction): void {
    if (response.locals.user) {
      throw new HttpError(StatusCodes.FORBIDDEN, 'Регистрация доступна только гостям.');
    }
    next();
  }
}

export class RequireUserMiddleware implements Middleware {
  public execute(_request: Request, response: AuthResponse, next: NextFunction): void {
    if (!response.locals.user) {
      response.set('WWW-Authenticate', 'Bearer');
      throw new HttpError(StatusCodes.UNAUTHORIZED, 'Требуется авторизация.');
    }
    next();
  }
}
