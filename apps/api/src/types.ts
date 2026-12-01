export interface SessionUser {
  id: string;
  email: string;
  baseCurrency: string;
}

/** Hono context variables available on authenticated routes. */
export interface AuthEnv {
  Variables: {
    user: SessionUser;
  };
}
