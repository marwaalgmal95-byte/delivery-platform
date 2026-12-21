export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new ApiError(400, 'VALIDATION_ERROR', message, details);
export const unauthorized = (message = 'Sign in required') => new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You are not allowed to do this') => new ApiError(403, 'FORBIDDEN', message);
export const notFound = (what) => new ApiError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (message, details, code = 'INVALID_TRANSITION') => new ApiError(409, code, message, details);
export const planLimit = (message, details) => new ApiError(402, 'PLAN_LIMIT_REACHED', message, details);

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
