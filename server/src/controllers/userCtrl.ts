import { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditSvc.js';
import { createUserSchema, updateUserSchema } from '../validation/schemas.js';

export async function listUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await query(
      `SELECT user_id, full_name, username, email, role, is_active, created_at
       FROM users
       ORDER BY user_id ASC`
    );
    res.json({ users: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = createUserSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(data.password, 12);

    const result = await query<{
      user_id: number;
      full_name: string;
      username: string;
      email: string;
      role: string;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO users (full_name, username, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING user_id, full_name, username, email, role, is_active, created_at`,
      [data.full_name, data.username, data.email, passwordHash, data.role]
    );

    const created = result.rows[0];
    await logAudit({
      user_id: req.user!.user_id,
      action_type: 'USER_CREATED',
      entity_name: 'users',
      entity_id: created.user_id,
      details: { username: created.username, role: created.role },
    });

    res.status(201).json({ user: created });
  } catch (err) {
    next(err);
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new AppError(400, 'Invalid user ID');
    }

    const data = updateUserSchema.parse(req.body);
    const existingRes = await query<{
      user_id: number;
      full_name: string;
      role: string;
      is_active: boolean;
    }>('SELECT user_id, full_name, role, is_active FROM users WHERE user_id = $1', [targetId]);

    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError(404, 'User not found');
    }

    let passwordHash: string | null = null;
    if (data.password) {
      passwordHash = await bcrypt.hash(data.password, 12);
    }

    const result = await query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           role = COALESCE($2, role),
           is_active = COALESCE($3, is_active),
           password_hash = COALESCE($4, password_hash)
       WHERE user_id = $5
       RETURNING user_id, full_name, username, email, role, is_active, created_at`,
      [data.full_name ?? null, data.role ?? null, data.is_active ?? null, passwordHash, targetId]
    );

    await logAudit({
      user_id: req.user!.user_id,
      action_type: 'USER_UPDATED',
      entity_name: 'users',
      entity_id: targetId,
      details: {
        previous: { full_name: existing.full_name, role: existing.role, is_active: existing.is_active },
        changes: {
          ...(data.full_name !== undefined ? { full_name: data.full_name } : {}),
          ...(data.role !== undefined ? { role: data.role } : {}),
          ...(data.is_active !== undefined ? { is_active: data.is_active } : {}),
          ...(data.password ? { password_changed: true } : {}),
        },
      },
    });

    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const offset = (page - 1) * limit;

    const logsRes = await query(
      `SELECT
         a.log_id,
         a.user_id,
         u.full_name AS user_name,
         u.username,
         a.action_type,
         a.entity_name,
         a.entity_id,
         a.details,
         a.created_at
       FROM audit_logs a
       JOIN users u ON u.user_id = a.user_id
       ORDER BY a.created_at DESC, a.log_id DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const countRes = await query<{ total: string }>('SELECT COUNT(*)::text AS total FROM audit_logs');

    res.json({
      logs: logsRes.rows,
      pagination: {
        page,
        limit,
        total: Number(countRes.rows[0]?.total ?? 0),
      },
    });
  } catch (err) {
    next(err);
  }
}
