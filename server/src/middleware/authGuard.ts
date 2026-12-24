import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { AppError } from './errorHandler.js';

export type UserRole = 'OWNER' | 'INVENTORY_CLERK' | 'CASHIER' | 'ADMIN';

export interface AuthUser {
  user_id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'dev_secret_change_in_production';
}

export function hasRole(role: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(role);
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required');
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret()) as { user_id: number };

    const result = await query<{
      user_id: number;
      username: string;
      full_name: string;
      email: string;
      role: UserRole;
      is_active: boolean;
    }>(
      'SELECT user_id, username, full_name, email, role, is_active FROM users WHERE user_id = $1',
      [decoded.user_id]
    );

    const user = result.rows[0];
    if (!user) {
      throw new AppError(401, 'Invalid token user');
    }
    if (!user.is_active) {
      throw new AppError(403, 'Account is deactivated');
    }

    req.user = {
      user_id: user.user_id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, 'Invalid or expired token'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required'));
      return;
    }
    if (!hasRole(req.user.role, allowedRoles)) {
      next(new AppError(403, 'Access denied'));
      return;
    }
    next();
  };
}
