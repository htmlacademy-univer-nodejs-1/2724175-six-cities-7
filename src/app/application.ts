import cors from 'cors';
import express from 'express';
import asyncHandler from 'express-async-handler';
import { mkdir } from 'node:fs/promises';
import { resolve as resolvePath } from 'node:path';
import { Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { StatusCodes } from 'http-status-codes';
import { inject, injectable } from 'inversify';
import { Component } from '../shared/di/component.js';
import { Config } from '../shared/libs/config/config.interface.js';
import { DatabaseClient } from '../shared/libs/database-client/database-client.interface.js';
import { Logger } from '../shared/libs/logger/logger.interface.js';
import { OfferService } from '../shared/modules/offer/offer-service.interface.js';
import { UserService } from '../shared/modules/user/user-service.interface.js';
import { ExceptionFilter, HttpError } from '../shared/libs/rest/exception-filter.js';
import { UploadStorage } from '../shared/libs/rest/upload-storage.js';
import { CommentService } from '../shared/modules/comment/comment-service.interface.js';
import { AccessToken } from './auth/access-token.js';
import { IdentifyUserMiddleware } from './auth/auth.middleware.js';
import { CommentsController } from './controllers/comments.controller.js';
import { OffersController } from './controllers/offers.controller.js';
import { FavoritesController } from './controllers/favorites.controller.js';
import { UsersController } from './controllers/users.controller.js';
import { ImagesController } from './controllers/images.controller.js';

@injectable()
export class Application {
  private readonly app = express();

  constructor(
    @inject(Component.Logger) private readonly logger: Logger,
    @inject(Component.Config) private readonly config: Config,
    @inject(Component.DatabaseClient) private readonly database: DatabaseClient,
    @inject(Component.OfferService) private readonly offers: OfferService,
    @inject(Component.UserService) private readonly users: UserService,
    @inject(Component.CommentService) private readonly comments: CommentService
  ) {}

  public async init(): Promise<Server> {
    const uploadDirectory = resolvePath(this.config.get('UPLOAD_DIRECTORY'));
    await mkdir(uploadDirectory, { recursive: true });
    this.registerMiddleware(uploadDirectory);
    this.registerRoutes(uploadDirectory);
    this.app.use(new ExceptionFilter(this.logger).catch);
    const host = this.config.get('DB_HOST');
    const address = host.includes(':') ? `[${host}]` : host;
    const user = encodeURIComponent(this.config.get('DB_USER'));
    const password = encodeURIComponent(this.config.get('DB_PASSWORD'));
    const db = encodeURIComponent(this.config.get('DB_NAME'));
    await this.database.connect(`mongodb://${user}:${password}@${address}:${this.config.get('DB_PORT')}/${db}?authSource=admin`);
    const port = this.config.get('PORT');
    try {
      const server = await new Promise<Server>((resolve, reject) => {
        const listener = this.app.listen(port, () => {
          listener.off('error', reject);
          resolve(listener);
        });
        listener.once('error', reject);
      });
      server.once('close', () => {
        void this.database.disconnect().catch((error: Error) => this.logger.error('Ошибка закрытия соединения.', error));
      });
      this.logger.info('Приложение инициализировано.', { port });
      return server;
    } catch (error) {
      await this.database.disconnect();
      throw error;
    }
  }

  private registerMiddleware(uploadDirectory: string): void {
    this.app.disable('x-powered-by');
    this.app.use(cors());
    this.app.use(express.json());
    this.app.use('/upload', express.static(uploadDirectory, {
      index: false, redirect: false, setHeaders: (response) => response.setHeader('X-Content-Type-Options', 'nosniff')
    }));
    this.app.get('/static/default-avatar.jpg', (_request, response, next) => {
      response.sendFile(fileURLToPath(new URL('../../markup/img/avatar-max.jpg', import.meta.url)), (error) => {
        if (error) {
          return next(error);
        }
      });
    });
  }

  private registerRoutes(uploadDirectory: string): void {
    const tokens = new AccessToken(this.config.get('JWT_SECRET'));
    const identifyUser = new IdentifyUserMiddleware(tokens, this.users);
    this.app.use((_request, response, next) => {
      response.vary('Authorization').set('Cache-Control', 'no-store');
      next();
    });
    this.app.use(asyncHandler(identifyUser.execute.bind(identifyUser)));
    this.app.use('/offers', new OffersController(this.offers).router);
    this.app.use('/offers', new CommentsController(this.comments, this.offers).router);
    this.app.use('/favorites', new FavoritesController(this.offers, this.users).router);
    const uploadStorage = new UploadStorage(uploadDirectory);
    this.app.use('/users', new UsersController(this.users, this.config.get('SALT'), tokens, uploadStorage).router);
    this.app.use('/images', new ImagesController(uploadStorage).router);
    this.app.use((_request, _response, next) => {
      next(new HttpError(StatusCodes.NOT_FOUND, 'Маршрут не найден.'));
    });
  }
}
