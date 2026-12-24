import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  // Handle common PostgreSQL constraint errors cleanly
  const pgErr = err as { code?: string; detail?: string; message?: string };
  if (pgErr?.code === '23505') {
    res.status(409).json({
      error: 'Duplicate record violates unique constraint',
      details: pgErr.detail,
    });
    return;
  }
  if (pgErr?.code === '23503') {
    res.status(400).json({
      error: 'Referenced record does not exist',
      details: pgErr.detail,
    });
    return;
  }
  if (pgErr?.code === '23514') {
    res.status(400).json({
      error: 'Database constraint violation',
      details: pgErr.message,
    });
    return;
  }

  console.error('[errorHandler]', err);
  res.status(500).json({ error: 'Internal server error' });
}
