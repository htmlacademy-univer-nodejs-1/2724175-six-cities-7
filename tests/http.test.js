import 'reflect-metadata';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { decodeJwt, SignJWT } from 'jose';
import { AccessToken } from '../dist/app/auth/access-token.js';
import { hashPassword } from '../dist/shared/modules/user/password.js';
import { Component } from '../dist/shared/di/component.js';
import { createContainer } from '../dist/shared/di/container.js';
import { OfferNotFoundError } from '../dist/shared/modules/offer/offer-not-found.error.js';
import { CITY_LOCATIONS } from '../dist/shared/types/index.js';

const id = '6329c3d6a04ab1061c6425ea';
const otherId = '6329c3d6a04ab1061c6425ec';
const password = 'demo1234';
const salt = 'test';
const secret = 'test-only-generated-signing-secret';
const tokens = new AccessToken(secret);
const user = { id, name: 'Гость', email: 'guest@example.com', type: 'обычный', password: await hashPassword(password, salt), favorites: [id] };
const otherUser = { ...user, id: otherId, email: 'other@example.com', favorites: [] };
const location = CITY_LOCATIONS.Paris;
const fields = {
  title: 'Тестовая квартира', price: 150, housingType: 'apartment', city: { name: 'Paris', location },
  postDate: new Date('2026-10-01T10:00:00Z'), isPremium: true, rating: 4, commentCount: 2,
  previewImage: 'https://example.com/preview.jpg', description: 'Квартира рядом с центральным парком.',
  images: Array(6).fill('https://example.com/photo.jpg'), roomsCount: 2, guestsCount: 3,
  amenities: ['Washer'], location, ratingSum: 8
};
const offer = { ...fields, id, author: user, toObject: () => fields };
const missingId = '6329c3d6a04ab1061c6425eb';
const offerBody = Object.fromEntries([
  'title', 'price', 'housingType', 'isPremium', 'previewImage', 'description', 'images',
  'roomsCount', 'guestsCount', 'amenities', 'location'
].map((key) => [key, fields[key]]));
Object.assign(offerBody, { city: 'Paris' });
const commentBody = { text: 'Отличная квартира!', rating: 4 };

async function start(t, overrides = {}) {
  const container = createContainer();
  const logs = [];
  container.rebind(Component.Logger).toConstantValue({ info() {}, warn() {}, error: (...args) => logs.push(args) });
  const directory = await mkdtemp(join(tmpdir(), 'six-cities-upload-test-'));
  const uploadDirectory = join(directory, 'files');
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = { UPLOAD_DIRECTORY: uploadDirectory, PORT: 0, DB_HOST: '127.0.0.1', DB_PORT: 27017, DB_USER: 'test', DB_PASSWORD: 'test', DB_NAME: 'test', SALT: salt, JWT_SECRET: secret };
  container.rebind(Component.Config).toConstantValue({ get: (key) => config[key] });
  container.rebind(Component.DatabaseClient).toConstantValue({ connect: async () => {}, disconnect: async () => {} });
  container.rebind(Component.OfferService).toConstantValue({
    find: async () => [offer], findPremiumByCity: async () => [offer], findById: async (value) => value === id ? offer : null,
    exists: async (value) => value.toLowerCase() === id,
    isAuthor: async (offerId, userId) => offerId.toLowerCase() === id && userId === id,
    ...overrides.offers
  });
  container.rebind(Component.UserService).toConstantValue({
    create: async () => user,
    findById: async (value) => [user, otherUser].find((item) => item.id === value) ?? null,
    findByEmail: async (value) => [user, otherUser].find((item) => item.email === value) ?? null,
    ...overrides.users
  });
  container.rebind(Component.CommentService).toConstantValue({ ...overrides.comments });
  const server = await container.get(Component.Application).init();
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    await closed;
  });
  const request = (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
  const ownerToken = await tokens.sign(id);
  const authorized = (path, options, token = ownerToken) => request(path, withToken(token, options));
  return { request, authorized, logs, uploadDirectory };
}

const withToken = (token, options) => ({ ...options, headers: { ...options?.headers, authorization: `Bearer ${token}` } });
const json = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body });

test('Express возвращает краткие и полные предложения без внутренних полей', async (t) => {
  const { request } = await start(t);
  const response = await request('/offers?limit=3');
  assert.equal(response.status, 200);
  const [preview] = await response.json();
  assert.equal(preview.city, 'Paris');
  assert.equal(preview.isFavorite, false);
  assert.equal('description' in preview, false);
  assert.equal('ratingSum' in preview, false);
  assert.equal((await request('/offers/cities/Paris/premium')).status, 200);
  const detail = await (await request(`/offers/${id}`)).json();
  assert.equal(detail.author.id, id);
  assert.equal('password' in detail.author, false);
  assert.deepEqual(detail.location, location);
});

test('регистрация возвращает 201 без пароля, а повторный email — 409', async (t) => {
  let calls = 0;
  const { request } = await start(t, { users: { create: async (dto) => {
    assert.equal(dto.email, user.email);
    if (calls++) throw Object.assign(new Error('duplicate'), { code: 11000 });
    return user;
  } } });
  const body = JSON.stringify({ name: user.name, email: user.email, password: 'demo1234', type: user.type });
  const created = await request('/users/register', json(body));
  assert.equal(created.status, 201);
  assert.equal('password' in await created.json(), false);
  assert.equal((await request('/users/register', json(body))).status, 409);
});

test('фильтр разделяет некорректный запрос, отсутствующий маршрут и сбой сервера', async (t) => {
  const { request, logs } = await start(t, { offers: { find: async () => { throw new URIError('Внутренняя деталь'); } } });
  assert.equal((await request('/users/register', json('{'))).status, 400);
  assert.equal((await request('/offers/not-an-id')).status, 400);
  assert.equal((await request('/missing')).status, 404);
  const failure = await request('/offers');
  assert.equal(failure.status, 500);
  assert.deepEqual(await failure.json(), { error: 'Внутренняя ошибка сервера.' });
  assert.equal(logs[0][1].message, 'Внутренняя деталь');
});

test('ошибка декодирования параметра Express возвращает 400 до вызова сервиса', async (t) => {
  const { request, logs } = await start(t, { offers: {
    findById: () => assert.fail('Некорректный параметр передан в сервис')
  } });
  const response = await request('/offers/%E0%A4%A');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Некорректное кодирование параметра маршрута.' });
  assert.deepEqual(logs, []);
});

test('вход выдаёт JWT, а профиль по токену не содержит пароль', async (t) => {
  const { request } = await start(t);
  const login = await request('/users/login', json(JSON.stringify({ email: user.email, password })));
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('cache-control'), 'no-store');
  const { token } = await login.json();
  const { iat, exp } = decodeJwt(token);
  assert.equal(exp - iat, 24 * 60 * 60);
  const profile = await request('/users/login/me', withToken(token));
  assert.equal(profile.status, 200);
  assert.deepEqual(await profile.json(), {
    id, name: user.name, email: user.email, type: user.type, avatarPath: '/static/default-avatar.jpg'
  });
});

test('вход отклоняет невалидное тело, неверный пароль и неизвестный email', async (t) => {
  const { request } = await start(t);
  assert.equal((await request('/users/login', json('{}'))).status, 400);
  for (const body of [{ email: user.email, password: 'wrong123' }, { email: 'unknown@example.com', password }]) {
    const response = await request('/users/login', json(JSON.stringify(body)));
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Неверный email или пароль.' });
  }
});

test('закрытые маршруты требуют токен', async (t) => {
  const { request, authorized } = await start(t);
  for (const [path, method] of [
    ['/users/login/me', 'GET'], ['/users/avatar', 'POST'], ['/images', 'POST'],
    ['/offers', 'POST'], [`/offers/${id}`, 'PATCH'], [`/offers/${id}`, 'DELETE'],
    [`/offers/${id}/comments`, 'POST'], ['/favorites', 'GET'],
    [`/favorites/${id}`, 'POST'], [`/favorites/${id}`, 'DELETE']
  ]) {
    const response = await request(path, { method });
    assert.equal(response.status, 401, `${method} ${path}`);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
  }
  assert.equal((await authorized('/images', { method: 'POST' })).status, 501);
});

test('недействительный токен не открывает профиль', async (t) => {
  const { authorized } = await start(t);
  const expired = await new SignJWT({ sub: id, iss: 'six-cities', aud: 'six-cities-api', iat: 1, exp: 2 })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).sign(new TextEncoder().encode(secret));
  const wrongKey = await new AccessToken('another-test-only-signing-secret').sign(id);
  for (const token of ['invalid', expired, wrongKey, await tokens.sign(missingId)]) {
    assert.equal((await authorized('/users/login/me', {}, token)).status, 401);
  }
});

test('регистрация отклоняет авторизованного клиента до валидации DTO', async (t) => {
  const { authorized } = await start(t, { users: { create: () => assert.fail('Авторизованный клиент дошёл до регистрации') } });
  const body = JSON.stringify({ name: user.name, email: user.email, password, type: user.type });
  assert.equal((await authorized('/users/register', json(body))).status, 403);
  assert.equal((await authorized('/users/register', json('{}'))).status, 403);
});

test('списки и карточка показывают избранное только текущего пользователя', async (t) => {
  const { request, authorized } = await start(t);
  const otherToken = await tokens.sign(otherId);
  for (const path of ['/offers', '/offers/cities/Paris/premium', `/offers/${id}`]) {
    const flag = async (response) => {
      assert.equal(response.status, 200);
      const body = await response.json();
      return (Array.isArray(body) ? body[0] : body).isFavorite;
    };
    assert.equal(await flag(await request(path)), false);
    assert.equal(await flag(await authorized(path)), true);
    assert.equal(await flag(await authorized(path, {}, otherToken)), false);
    assert.equal(await flag(await authorized(path, {}, 'invalid')), false);
  }
});

test('предложение создаётся от имени пользователя из токена', async (t) => {
  let input;
  const createdOffer = { ...offer, toObject: () => ({ ...fields, rating: 0, commentCount: 0 }) };
  const { authorized } = await start(t, { offers: {
    create: async (dto) => { input = dto; return createdOffer; }, findById: async () => createdOffer
  } });
  const response = await authorized('/offers', json(JSON.stringify(offerBody)));
  assert.equal(response.status, 201);
  assert.equal(String(input.author), id);
  assert.deepEqual(input.city, { name: 'Paris', location });
  const result = await response.json();
  assert.equal(result.author.id, id);
  assert.equal(result.rating, 0);
  assert.equal((await authorized('/offers', json(JSON.stringify({ ...offerBody, authorId: missingId })))).status, 400);
});

test('автор обновляет и удаляет существующее предложение', async (t) => {
  const { authorized } = await start(t, { offers: {
    updateById: async (value, dto) => {
      assert.equal(dto.price, 200);
      return value.toLowerCase() === id ? { ...offer, toObject: () => ({ ...fields, price: dto.price }) } : null;
    }, deleteById: async (value) => value === id ? offer : null
  } });
  const patch = { ...json('{"price":200}'), method: 'PATCH' };
  assert.equal((await (await authorized(`/offers/${id.toUpperCase()}`, patch)).json()).price, 200);
  assert.equal((await authorized(`/offers/${missingId}`, patch)).status, 404);
  const deleted = await authorized(`/offers/${id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
  assert.equal((await authorized(`/offers/${missingId}`, { method: 'DELETE' })).status, 404);
});

test('избранное меняется только для пользователя из токена', async (t) => {
  let saved = false;
  const { authorized } = await start(t, { offers: { findFavorites: async (userId) => {
    assert.equal(userId, id);
    return saved ? [offer] : [];
  } }, users: {
    addToFavorites: async (userId, offerId) => { assert.deepEqual([userId, offerId], [id, id]); saved = true; return user; },
    removeFromFavorites: async (userId, offerId) => { assert.deepEqual([userId, offerId], [id, id]); saved = false; return user; }
  } });
  const path = `/favorites/${id}`;
  assert.equal((await (await authorized(path, { method: 'POST' })).json()).isFavorite, true);
  assert.equal((await (await authorized(`/favorites?userId=${otherId}`)).json())[0].isFavorite, true);
  assert.equal((await (await authorized(path, { method: 'DELETE' })).json()).isFavorite, false);
  assert.deepEqual(await (await authorized('/favorites')).json(), []);
  assert.equal((await authorized(`/favorites/${missingId}`, { method: 'POST' })).status, 404);
});

test('комментарии можно добавить и прочитать, но нельзя изменить или удалить напрямую', async (t) => {
  const comments = [];
  const { request, authorized } = await start(t, { comments: {
    findByOfferId: async (value) => { assert.equal(value, id); return comments; },
    create: async (dto) => {
      assert.deepEqual([String(dto.offer), String(dto.author)], [id, id]);
      const comment = { ...dto, id, author: user, postDate: fields.postDate };
      comments.push(comment);
      return comment;
    }
  } });
  const path = `/offers/${id}/comments`;
  const created = await authorized(path, json(JSON.stringify(commentBody)));
  assert.equal(created.status, 201);
  const comment = await created.json();
  assert.deepEqual(Object.keys(comment).sort(), ['author', 'id', 'postDate', 'rating', 'text']);
  assert.equal(comment.author.id, id);
  assert.equal('password' in comment.author, false);
  assert.deepEqual(await (await request(path)).json(), [comment]);
  assert.equal((await request(path, { method: 'DELETE' })).status, 404);
  assert.equal((await request(path, { ...json('{}'), method: 'PATCH' })).status, 404);
  assert.equal((await request(`/offers/${missingId}/comments`)).status, 404);
  assert.equal((await authorized(path, json(JSON.stringify({ ...commentBody, authorId: missingId })))).status, 400);
});

test('валидация отклоняет некорректные ObjectId и query до вызова сервисов', async (t) => {
  const unexpected = () => assert.fail('Невалидный запрос передан в сервис');
  const { authorized } = await start(t, { offers: {
    find: unexpected, findById: unexpected, findPremiumByCity: unexpected, exists: unexpected,
    updateById: unexpected, deleteById: unexpected
  }, users: { exists: unexpected } });
  const paths = [
    ['/offers?limit=0'], ['/offers?limit=1&limit=2'], ['/offers?limit=9007199254740992'], ['/offers/cities/Rome/premium'],
    ['/offers/bad'], ['/offers/bad', 'PATCH'], ['/offers/bad', 'DELETE'], ['/offers/bad/comments'],
    ['/offers/bad/comments', 'POST'], ['/favorites/bad', 'POST'], ['/favorites/bad', 'DELETE']
  ];
  for (const [path, method] of paths) {
    assert.equal((await authorized(path, { method })).status, 400, `${method ?? 'GET'} ${path}`);
  }
});

test('валидация DTO не передаёт невалидное тело в сервисы', async (t) => {
  const unexpected = () => assert.fail('Невалидный запрос передан в сервис');
  const { request, authorized } = await start(t, { offers: { updateById: unexpected, create: unexpected, exists: unexpected },
    users: { exists: unexpected, create: unexpected }, comments: { create: unexpected } });
  for (const body of [[], {}, { ...offerBody, images: [] }, { ...offerBody, location: [{ ...location }] },
    { ...offerBody, location: { ...location, latitude: 91 } }, { ...offerBody, authorId: 'bad' },
    { ...offerBody, price: '150' }, { ...offerBody, rating: 5 }]) {
    assert.equal((await authorized('/offers', json(JSON.stringify(body)))).status, 400);
  }
  for (const body of [{}, { price: null }, { authorId: id }, { location: { latitude: 50 } }]) {
    assert.equal((await authorized(`/offers/${id}`, { ...json(JSON.stringify(body)), method: 'PATCH' })).status, 400);
  }
  for (const body of [{ ...commentBody, text: 'да' }, { ...commentBody, rating: 4.5 }, { ...commentBody, postDate: fields.postDate }]) {
    assert.equal((await authorized(`/offers/${id}/comments`, json(JSON.stringify(body)))).status, 400);
  }
  const registerBody = { name: user.name, email: user.email, password: 'demo1234', type: user.type };
  for (const body of [{ ...registerBody, email: 'bad' }, { ...registerBody, password: 'short' },
    { ...registerBody, avatarPath: 'https://example.com/avatar.gif' }]) {
    assert.equal((await request('/users/register', json(JSON.stringify(body)))).status, 400);
  }
});


test('вложенные объекты проверяются до преобразования DTO и не доходят до сервисов', async (t) => {
  const unexpected = () => assert.fail('Невалидный запрос передан в сервис');
  const { authorized, logs } = await start(t, { offers: { create: unexpected, updateById: unexpected },
    users: { exists: unexpected } });
  const invalidLocations = [
    { ...location, latitude: { constructor: 'не конструктор', value: 1 } },
    { ...location, constructor: null },
    { ...location, toString: 'лишнее поле' },
    { ...location, extra: 1 },
    { ...location, ['__proto__']: {} }
  ];
  for (const location of invalidLocations) {
    assert.equal((await authorized('/offers', json(JSON.stringify({ ...offerBody, location })))).status, 400);
    assert.equal((await authorized(`/offers/${id}`, { ...json(JSON.stringify({ location })), method: 'PATCH' })).status, 400);
  }
  assert.deepEqual(logs, []);
});

test('ссылки на изображения в запросах требуют префикс http:// или https://', async (t) => {
  const unexpected = () => assert.fail('Невалидный запрос передан в сервис');
  const { authorized } = await start(t, { offers: { create: unexpected, updateById: unexpected },
    users: { exists: unexpected } });
  for (const url of ['http:example.com/photo.jpg', 'ftp://example.com/photo.jpg']) {
    for (const patch of [{ previewImage: url }, { images: [url, ...offerBody.images.slice(1)] }]) {
      assert.equal((await authorized('/offers', json(JSON.stringify({ ...offerBody, ...patch })))).status, 400);
      assert.equal((await authorized(`/offers/${id}`, { ...json(JSON.stringify(patch)), method: 'PATCH' })).status, 400);
    }
  }
});

test('исчезновение предложения при записи даёт 404, неожиданный сбой даёт 500', async (t) => {
  let error = new OfferNotFoundError();
  const fail = async () => { throw error; };
  const { authorized } = await start(t, { comments: { create: fail }, users: { addToFavorites: fail } });
  const addComment = () => authorized(`/offers/${id}/comments`, json(JSON.stringify(commentBody)));
  const addFavorite = () => authorized(`/favorites/${id}`, { method: 'POST' });
  for (const send of [addComment, addFavorite]) {
    const response = await send();
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Предложение не найдено.' });
  }
  error = new Error('Предложение не найдено.');
  for (const send of [addComment, addFavorite]) {
    const response = await send();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Внутренняя ошибка сервера.' });
  }
});


function multipart(bytes, type = 'image/png', field = 'avatar') {
  const body = new FormData();
  body.append(field, new Blob([bytes], { type }), 'original-name.bin');
  return { method: 'POST', body };
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2hYAAAAASUVORK5CYII=', 'base64');

test('аватар сохраняется с новым именем, обновляет пользователя и отдаётся как статика', async (t) => {
  let avatar;
  const { request, authorized, uploadDirectory } = await start(t, { users: { updateById: async (value, dto) => {
    assert.equal(value, id);
    avatar = dto.avatar;
    return user;
  } } });
  for (const [bytes, type, extension] of [
    [png, 'image/png', 'png'],
    [await readFile(new URL('../markup/img/avatar-max.jpg', import.meta.url)), 'image/jpeg', 'jpg']
  ]) {
    const response = await authorized('/users/avatar', multipart(bytes, type));
    assert.equal(response.status, 201);
    const { avatarPath } = await response.json();
    assert.equal(avatar, avatarPath);
    assert.match(avatarPath, new RegExp(`^/upload/[\\w-]{21}\\.${extension}$`));
    assert.deepEqual(await readFile(join(uploadDirectory, avatarPath.split('/').pop())), bytes);
    const image = await request(avatarPath);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), type);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
  }
  assert.equal((await request('/static/default-avatar.jpg')).status, 200);
  assert.equal((await readdir(uploadDirectory)).length, 2);
});

test('некорректная multipart-загрузка отклоняется до обращения к базе', async (t) => {
  const unexpected = () => assert.fail('Невалидная загрузка дошла до сервиса');
  const { authorized, uploadDirectory } = await start(t, { users: { exists: unexpected, updateById: unexpected } });
  const path = '/users/avatar';
  const invalid = [
    { method: 'POST' }, multipart(png, 'text/plain'), multipart(Buffer.from('не PNG')),
    multipart(png, 'image/png', 'image'), multipart(Buffer.alloc(5 * 1024 * 1024 + 1)),
    { method: 'POST', headers: { 'content-type': 'multipart/form-data' }, body: 'invalid' }
  ];
  for (const options of invalid) {
    assert.equal((await authorized(path, options)).status, 400);
  }
  assert.deepEqual(await readdir(uploadDirectory), []);
});

test('аватар не остаётся на диске для отсутствующего или удалённого пользователя', async (t) => {
  const { authorized, uploadDirectory } = await start(t, { users: { updateById: async () => null } });
  assert.equal((await authorized('/users/avatar', multipart(png), await tokens.sign(missingId))).status, 401);
  assert.equal((await authorized('/users/avatar', multipart(png))).status, 404);
  assert.deepEqual(await readdir(uploadDirectory), []);
});

test('middleware возвращает 404 без чтения или изменения отсутствующего предложения', async (t) => {
  const unexpected = () => assert.fail('Обработчик вызван для отсутствующего предложения');
  const { authorized } = await start(t, { offers: { findById: unexpected, deleteById: unexpected, updateById: unexpected } });
  const path = `/offers/${missingId}`;
  for (const options of [{}, { ...json('{"price":200}'), method: 'PATCH' }, { method: 'DELETE' }]) {
    assert.equal((await authorized(path, options)).status, 404);
  }
});


test('другой пользователь не может изменить или удалить предложение', async (t) => {
  const unexpected = () => assert.fail('Чужое предложение передано на изменение');
  const { authorized } = await start(t, { offers: { updateById: unexpected, deleteById: unexpected } });
  const token = await tokens.sign(otherId);
  assert.equal((await authorized(`/offers/${id}`, { ...json('{"price":200}'), method: 'PATCH' }, token)).status, 403);
  assert.equal((await authorized(`/offers/${id}`, { method: 'DELETE' }, token)).status, 403);
});
