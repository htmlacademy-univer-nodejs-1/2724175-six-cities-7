import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextFunction, Request, RequestHandler, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import mime from 'mime-types';
import multer from 'multer';
import { nanoid } from 'nanoid';
import { HttpError } from './exception-filter.js';
import { Middleware } from './middleware.interface.js';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const signatures = new Map([
  ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff])]
]);
const multipartErrors = new Set([
  'Malformed content type', 'Multipart: Boundary not found', 'Unexpected end of form', 'Unexpected end of file', 'Malformed part header'
]);

export class UploadFileMiddleware implements Middleware {
  private readonly parse: RequestHandler;

  constructor(private readonly directory: string, field: string) {
    this.parse = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 0 }
    }).single(field);
  }

  public async execute(request: Request, response: Response, next: NextFunction): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.parse(request, response, (error?: unknown) => {
        if (error instanceof multer.MulterError || (error instanceof Error && multipartErrors.has(error.message))) {
          reject(new HttpError(StatusCodes.BAD_REQUEST, 'Ожидается один файл JPG или PNG размером до 5 МБ.'));
        } else if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
    const file = request.file;
    if (!file) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Файл не передан.');
    }
    const signature = signatures.get(file.mimetype);
    const extension = mime.extension(file.mimetype);
    if (!signature || !extension || !file.buffer.subarray(0, signature.length).equals(signature)) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Допустимы только изображения JPG и PNG.');
    }
    file.filename = `${nanoid()}.${extension === 'jpeg' ? 'jpg' : extension}`;
    file.path = join(this.directory, file.filename);
    next();
  }

  public async save(file: Express.Multer.File): Promise<void> {
    await writeFile(file.path, file.buffer, { flag: 'wx' });
  }
}
