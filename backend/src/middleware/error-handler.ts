import type { ErrorRequestHandler, RequestHandler } from 'express';

export const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'The requested endpoint does not exist.' },
  });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const bodyErrorType = typeof error === 'object' && error !== null && 'type' in error
    ? error.type
    : undefined;

  if (bodyErrorType === 'entity.parse.failed') {
    response.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'The request body must be valid JSON.' },
    });
    return;
  }

  if (bodyErrorType === 'entity.too.large') {
    response.status(413).json({
      success: false,
      error: { code: 'BODY_TOO_LARGE', message: 'The request body exceeds the size limit.' },
    });
    return;
  }

  const errorCode = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : undefined;
  console.error('Unhandled API error:', {
    name: error instanceof Error ? error.name : 'UnknownError',
    ...(errorCode ? { code: errorCode } : {}),
  });
  response.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
  });
};
