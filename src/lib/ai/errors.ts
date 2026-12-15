/** Errors from an analysis request, mapped to stable codes the API route and UI understand. */
export class AnalystError extends Error {
  constructor(
    public code: 'not_configured' | 'refused' | 'truncated' | 'invalid_output' | 'upstream_busy' | 'upstream_auth' | 'upstream_error',
    message?: string,
  ) {
    super(message ?? code);
  }
}
