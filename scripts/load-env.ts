/**
 * Loads .env, .env.local and the other .env files the same way `next dev` / `next start` do,
 * so the CLI scripts see the same configuration as the server. Import it first.
 */
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
