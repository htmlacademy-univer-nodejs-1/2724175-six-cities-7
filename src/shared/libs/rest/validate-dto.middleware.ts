import { ClassConstructor, plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { DtoValidationError, HttpError } from './exception-filter.js';
import { Middleware } from './middleware.interface.js';

function hasReservedKeys(input: object): boolean {
  const pending = [input];
  while (pending.length > 0) {
    const value = pending.pop() as object;
    for (const [key, child] of Object.entries(value)) {
      if (Object.prototype.hasOwnProperty.call(Object.prototype, key)) {
        return true;
      }
      if (child !== null && typeof child === 'object') {
        pending.push(child);
      }
    }
  }
  return false;
}

const validationMessages: Partial<Record<string, string>> = {
  isLength: 'Недопустимая длина.',
  matches: 'Неверный формат или пустое значение.',
  isDefined: 'Обязательное поле.',
  isNumber: 'Укажите число.',
  isInt: 'Укажите целое число.',
  min: 'Значение меньше допустимого.',
  max: 'Значение больше допустимого.',
  isEmail: 'Укажите корректный email.',
  isUrl: 'Укажите корректный URL.',
  isOfferImage: 'Укажите HTTP(S)-ссылку или путь к загруженному изображению.',
  isBoolean: 'Допустимы только true и false.',
  isEnum: 'Выберите допустимое значение.',
  isIn: 'Выберите допустимое значение.',
  isArray: 'Ожидается список.',
  arrayMinSize: 'Недостаточно элементов в списке.',
  arrayMaxSize: 'Слишком много элементов в списке.',
  arrayUnique: 'Элементы списка не должны повторяться.',
  isObject: 'Ожидается объект.',
  nestedValidation: 'Ожидается объект.'
};

function fieldErrors(errors: ValidationError[], parent = ''): DtoValidationError['details'] {
  return errors.flatMap(({ property, constraints = {}, contexts, children = [] }) => {
    if ('whitelistValidation' in constraints || !property) {
      return [{ property: parent || 'request', messages: ['Запрос содержит неподдерживаемые поля.'] }];
    }
    const path = parent ? `${parent}.${property}` : property;
    const messages = [...new Set(Object.keys(constraints).map((rule) => {
      const message: unknown = contexts?.[rule]?.publicMessage;
      return typeof message === 'string' ? message : validationMessages[rule] ?? 'Недопустимое значение.';
    }))];
    return [...(messages.length ? [{ property: path, messages }] : []), ...fieldErrors(children, path)];
  });
}

export class ValidateDtoMiddleware implements Middleware {
  constructor(
    private readonly dto: ClassConstructor<object>,
    private readonly source: 'body' | 'query' | 'params' = 'body',
    private readonly partial = false
  ) {}

  public async execute(request: Request, _response: Response, next: NextFunction): Promise<void> {
    const input: unknown = request[this.source];
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
      (this.partial && Object.keys(input).length === 0)) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Ожидается объект с данными запроса.');
    }
    if (hasReservedKeys(input)) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Данные запроса не прошли проверку.');
    }
    const dto = plainToInstance(this.dto, input);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
      skipUndefinedProperties: this.partial,
      validationError: { target: false, value: false }
    });
    if (errors.length > 0) {
      throw new DtoValidationError(fieldErrors(errors));
    }
    if (this.partial && Object.values(dto).every((value) => value === undefined)) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Данные запроса не прошли проверку.');
    }
    request[this.source] = dto;
    next();
  }
}
