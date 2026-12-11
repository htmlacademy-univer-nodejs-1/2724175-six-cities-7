import { RequestHandler, Response, Router } from 'express';
import { ParamsDictionary, Query } from 'express-serve-static-core';
import asyncHandler from 'express-async-handler';
import { StatusCodes } from 'http-status-codes';
import { Middleware } from './middleware.interface.js';

export interface Route<Params = ParamsDictionary, Body = unknown, ReqQuery = Query, Locals extends Record<string, unknown> = Record<string, unknown>> {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  handler: RequestHandler<Params, unknown, Body, ReqQuery, Locals>;
  middleware?: readonly Middleware[];
}

export interface ControllerInterface {
  router: Router;
}

export abstract class Controller implements ControllerInterface {
  public readonly router = Router();

  protected addRoute<Params, Body, ReqQuery, Locals extends Record<string, unknown>>({ method, path, handler, middleware = [] }: Route<Params, Body, ReqQuery, Locals>): void {
    const handlers = middleware.map((item) => asyncHandler(item.execute.bind(item)));
    const beforeHandler = handlers as RequestHandler<Params, unknown, Body, ReqQuery, Locals>[];
    this.router[method]<Params, unknown, Body, ReqQuery, Locals>(path, ...beforeHandler, async (request, response, next) => {
      try {
        await handler.call(this, request, response, next);
      } catch (error) {
        return next(error);
      }
    });
  }

  protected ok(response: Response, data: unknown): void {
    response.status(StatusCodes.OK).json(data);
  }

  protected created(response: Response, data: unknown): void {
    response.status(StatusCodes.CREATED).json(data);
  }

  protected noContent(response: Response): void {
    response.status(StatusCodes.NO_CONTENT).end();
  }
}
