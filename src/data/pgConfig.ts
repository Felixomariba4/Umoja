/** Builds node-postgres connection options with SSL enabled automatically for Render and TLS-required URLs. */
export function buildPgConfig(connectionString: string) {
  const needsSsl = /render\.com|sslmode=require|ssl=true/i.test(connectionString);
  return {
    connectionString,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}
