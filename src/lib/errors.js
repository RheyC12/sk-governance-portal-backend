export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(error, _req, res, _next) {
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON' } });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the allowed size' } });
  }
  if (error?.name === 'ZodError') {
    return res.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: error.issues.map(({ path, message }) => ({ path, message })) } });
  }
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } });
  }
  if (error?.code === 'P2002') {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'A record with those values already exists' } });
  }
  if (error?.code === 'P2025') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested record was not found' } });
  }
  console.error('Unhandled request error', error?.name ?? 'Error', error?.code ?? '');
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
}
