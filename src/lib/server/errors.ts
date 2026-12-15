// An expected failure that is shown to the user. `code` is a message key.
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly vars: Record<string, string | number> = {},
    public readonly data?: unknown,
  ) {
    super(code)
    this.name = 'AppError'
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}
