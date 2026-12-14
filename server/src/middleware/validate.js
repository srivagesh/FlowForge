import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req[target] ('body' | 'query' | 'params') against a Zod schema
 * and replaces req[target] with the parsed/sanitized value.
 */
export function validate(schema, target = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'Validation failed', details));
    }
    req[target] = result.data;
    return next();
  };
}
