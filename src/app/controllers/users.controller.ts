import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { AccessToken } from '../auth/access-token.js';
import { PrivateResponse, RequireGuestMiddleware, RequireUserMiddleware } from '../auth/auth.middleware.js';
import { verifyPassword } from '../../shared/modules/user/password.js';
import { Controller } from '../../shared/libs/rest/controller.js';
import { HttpError } from '../../shared/libs/rest/exception-filter.js';
import { UploadFileMiddleware } from '../../shared/libs/rest/upload-file.middleware.js';
import { UploadStorage } from '../../shared/libs/rest/upload-storage.js';
import { ValidateDtoMiddleware } from '../../shared/libs/rest/validate-dto.middleware.js';
import { UserService } from '../../shared/modules/user/user-service.interface.js';
import { userResponse } from './responses.js';
import { LoginBody, RegisterBody } from './user-request.dto.js';

export class UsersController extends Controller {
  private readonly uploadStorage: UploadStorage;

  constructor(private readonly users: UserService, private readonly salt: string, private readonly tokens: AccessToken, uploadDirectory: string) {
    super();
    this.uploadStorage = new UploadStorage(uploadDirectory);
    this.addRoute({ method: 'post', path: '/register', handler: this.create, middleware: [new RequireGuestMiddleware(), new ValidateDtoMiddleware(RegisterBody)] });
    this.addRoute({ method: 'post', path: '/login', handler: this.login, middleware: [new ValidateDtoMiddleware(LoginBody)] });
    const requireUser = new RequireUserMiddleware();
    this.addRoute({ method: 'get', path: '/login/me', handler: this.me, middleware: [requireUser] });
    this.addRoute({ method: 'post', path: '/avatar', handler: this.uploadAvatar, middleware: [requireUser, new UploadFileMiddleware('avatar')] });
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

  private async login(request: Request<Record<string, string>, unknown, LoginBody>, response: Response): Promise<void> {
    const { email, password } = request.body;
    const user = await this.users.findByEmail(email);
    const matches = await verifyPassword(password, this.salt, user?.password);
    if (!matches || !user) {
      throw new HttpError(StatusCodes.UNAUTHORIZED, 'Неверный email или пароль.');
    }
    this.ok(response, { token: await this.tokens.sign(user.id) });
  }

  private async me(_request: Request, response: PrivateResponse): Promise<void> {
    this.ok(response, userResponse(response.locals.user));
  }

  private async uploadAvatar(request: Request, response: PrivateResponse): Promise<void> {
    const file = request.file;
    if (!file) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Файл не передан.');
    }
    const filename = await this.uploadStorage.save(file.buffer, file.mimetype);
    const avatarPath = `/upload/${filename}`;
    try {
      if (!await this.users.updateById(response.locals.user.id, { avatar: avatarPath })) {
        throw new HttpError(StatusCodes.NOT_FOUND, 'Пользователь не найден.');
      }
    } catch (error) {
      await this.uploadStorage.remove(filename);
      throw error;
    }
    this.created(response, { avatarPath });
  }
}
