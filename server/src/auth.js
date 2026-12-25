import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import { config } from './config.js';
import { unauthorized, forbidden } from './errors.js';

export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const checkPassword = (plain, hash) => bcrypt.compare(plain, hash || '');
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, merchantId: user.merchantId || null, courierId: user.courierId || null },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn },
  );
}

export const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, merchantId: u.merchantId || null, courierId: u.courierId || null,
});

// Reads the Bearer token if present. Never fails: routes decide with requireRole.
export function readAuth(req, _res, next) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) {
    try {
      const p = jwt.verify(h.slice(7), config.jwtSecret);
      req.auth = { userId: p.sub, role: p.role, merchantId: p.merchantId, courierId: p.courierId };
    } catch {
      req.authError = true;
    }
  }
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.auth) return next(unauthorized(req.authError ? 'Session expired, sign in again' : undefined));
  if (roles.length && !roles.includes(req.auth.role)) return next(forbidden());
  next();
};
