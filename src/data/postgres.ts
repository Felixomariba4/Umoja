import { Pool } from "pg";
import { Campaign, Contribution, CurrencyCode, PaymentGateway, Pledge, Report, User } from "../domain/types.js";
import { buildPgConfig } from "./pgConfig.js";

export interface EmailOtpChallenge {
  email: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
}

export interface PhoneOtpChallenge {
  phone: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  provider?: "twilio-verify" | "local";
}

export interface PersistedState {
  users: [string, User][];
  sessions: [string, string][];
  campaigns: [string, Campaign][];
  contributions: [string, Contribution][];
  pledges: [string, Pledge][];
  reports: [string, Report][];
  paymentAttempts: [string, { reference: string; contributionId: string; amountMinor: number; currency: CurrencyCode; provider?: PaymentGateway; providerOrderId?: string }][];
  processedWebhooks: string[];
  auditLog: { id: string; actorUserId: string | null; action: string; targetType: string; targetId: string; createdAt: string }[];
  emailOtps?: [string, EmailOtpChallenge][];
  phoneOtps?: [string, PhoneOtpChallenge][];
}

export class PostgresPersistence {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ ...buildPgConfig(connectionString), max: 5, connectionTimeoutMillis: 5000 });
  }

  async load(): Promise<PersistedState | null> {
    try {
      const result = await this.pool.query<{ state: PersistedState }>(
        "SELECT state FROM application_state WHERE id = 'main'",
      );
      return result.rows[0]?.state ?? null;
    } catch (error) {
      if ((error as { code?: string }).code === "42P01") {
        throw new Error("PostgreSQL schema is not migrated. Run `npm run db:migrate` before starting the API.");
      }
      throw error;
    }
  }

  async save(state: PersistedState) {
    await this.pool.query(
      `INSERT INTO application_state (id, state, updated_at)
       VALUES ('main', $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [JSON.stringify(state)],
    );
  }

  async close() {
    await this.pool.end();
  }
}
