import { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { getJwtSecret, UserRole } from '../middleware/authGuard.js';
import { AppError } from '../middleware/errorHandler.js';
import { loginSchema } from '../validation/schemas.js';

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { identifier, password } = loginSchema.parse(req.body);

    const result = await query<{
      user_id: number;
      full_name: string;
      username: string;
      email: string;
      password_hash: string;
      role: UserRole;
      is_active: boolean;
    }>(
      `SELECT user_id, full_name, username, email, password_hash, role, is_active
       FROM users
       WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)
       LIMIT 1`,
      [identifier]
    );

    const user = result.rows[0];
    if (!user) {
      throw new AppError(401, 'Invalid credentials');
    }
    if (!user.is_active) {
      throw new AppError(403, 'Account is deactivated. Contact an administrator.');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'Invalid credentials');
    }

    const token = jwt.sign(
      { user_id: user.user_id, role: user.role },
      getJwtSecret(),
      { expiresIn: '12h' }
    );

    res.json({
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: Request, res: Response): Promise<void> {
  res.json({ user: req.user });
}
