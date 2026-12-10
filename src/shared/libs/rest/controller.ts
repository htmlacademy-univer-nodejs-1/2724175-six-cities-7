import { RequestHandler, Response, Router } from 'express';
import { ParamsDictionary, Query } from 'express-serve-static-core';
import asyncHandler from 'express-async-handler';
import { StatusCodes } from 'http-status-codes';
import { Middleware } from './middleware.interface.js';

export interface Route<Params = ParamsDictionary, Body = unknown, ReqQuery = Query> {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  handler: RequestHandler<Params, unknown, Body, ReqQuery>;
  middleware?: readonly Middleware[];
}

export interface ControllerInterface {
  router: Router;
}

export abstract class Controller implements ControllerInterface {
  public readonly router = Router();

  protected addRoute<Params, Body, ReqQuery>({ method, path, handler, middleware = [] }: Route<Params, Body, ReqQuery>): void {
    const handlers = middleware.map((item) => asyncHandler(item.execute.bind(item)));
    const beforeHandler = handlers as RequestHandler<Params, unknown, Body, ReqQuery>[];
    this.router[method](path, ...beforeHandler, asyncHandler(handler.bind(this)));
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
