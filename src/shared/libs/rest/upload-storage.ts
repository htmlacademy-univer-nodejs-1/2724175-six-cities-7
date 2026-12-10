import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import mime from 'mime-types';
import { nanoid } from 'nanoid';

export class UploadStorage {
  constructor(private readonly directory: string) {}

  public async save(buffer: Buffer, mimeType: string): Promise<string> {
    const extension = mime.extension(mimeType);
    if (!extension) {
      throw new Error('Не удалось определить расширение файла.');
    }
    const filename = `${nanoid()}.${extension === 'jpeg' ? 'jpg' : extension}`;
    await writeFile(join(this.directory, filename), buffer, { flag: 'wx' });
    return filename;
  }

  public async remove(filename: string): Promise<void> {
    await rm(join(this.directory, filename), { force: true });
  }
}
