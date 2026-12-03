import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';

export function authenticate(req, _res, next) {
  const token = req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return next(new HttpError(401, 'AUTH_REQUIRED', 'Authentication is required'));
  try {
    const claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: claims.sub, role: claims.role };
    return next();
  } catch {
    return next(new HttpError(401, 'INVALID_TOKEN', 'The authentication token is invalid or expired'));
  }
}

export function allowRoles(...roles) {
  return (req, _res, next) => roles.includes(req.user?.role)
    ? next()
    : next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action'));
}
