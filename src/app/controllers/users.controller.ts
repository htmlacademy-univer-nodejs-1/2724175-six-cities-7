import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { DocumentExistsMiddleware } from '../../shared/libs/rest/document-exists.middleware.js';
import { Controller } from '../../shared/libs/rest/controller.js';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';
import { UploadFileMiddleware } from '../../shared/libs/rest/upload-file.middleware.js';
import { UploadStorage } from '../../shared/libs/rest/upload-storage.js';
import { ValidateDtoMiddleware } from '../../shared/libs/rest/validate-dto.middleware.js';
import { ValidateObjectIdMiddleware } from '../../shared/libs/rest/validate-object-id.middleware.js';
import { UserService } from '../../shared/modules/user/user-service.interface.js';
import { userResponse } from './responses.js';
import { LoginBody, RegisterBody } from './user-request.dto.js';

export class UsersController extends Controller {
  private readonly uploadStorage: UploadStorage;

  constructor(private readonly users: UserService, private readonly salt: string, uploadDirectory: string) {
    super();
    this.uploadStorage = new UploadStorage(uploadDirectory);
    this.addRoute({ method: 'post', path: '/register', handler: this.create, middleware: [new ValidateDtoMiddleware(RegisterBody)] });
    this.addRoute({ method: 'post', path: '/login', handler: this.login, middleware: [new ValidateDtoMiddleware(LoginBody)] });
    this.addRoute({ method: 'get', path: '/login/me', handler: this.me });
    this.addRoute({ method: 'post', path: '/:userId/avatar', handler: this.uploadAvatar, middleware: [
      new ValidateObjectIdMiddleware('userId'), new UploadFileMiddleware('avatar'),
      new DocumentExistsMiddleware(users, 'userId', 'Пользователь не найден.')
    ] });
  }

  private async create(request: Request<Record<string, string>, unknown, RegisterBody>, response: Response): Promise<void> {
    const { avatarPath, ...dto } = request.body;
    try {
      this.created(response, userResponse(await this.users.create({ ...dto, avatar: avatarPath }, this.salt)));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 11000) {
        throw new HttpError(StatusCodes.CONFLICT, 'Пользователь с таким email уже существует.');
      }
      throw error;
    }
  }

  private async login(): Promise<void> {
    throw new HttpError(StatusCodes.NOT_IMPLEMENTED, 'Вход пока недоступен.');
  }

  private async me(): Promise<void> {
    throw new HttpError(StatusCodes.NOT_IMPLEMENTED, 'Проверка авторизации пока недоступна.');
  }

  private async uploadAvatar(request: Request<{ userId: string }>, response: Response): Promise<void> {
    const file = request.file;
    if (!file) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Файл не передан.');
    }
    const filename = await this.uploadStorage.save(file.buffer, file.mimetype);
    const avatarPath = `/upload/${filename}`;
    try {
      if (!await this.users.updateById(request.params.userId, { avatar: avatarPath })) {
        throw new HttpError(StatusCodes.NOT_FOUND, 'Пользователь не найден.');
      }
    } catch (error) {
      await this.uploadStorage.remove(filename);
      throw error;
    }
    this.created(response, { avatarPath });
  }
}
