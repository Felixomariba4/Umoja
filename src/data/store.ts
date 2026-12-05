import { createHash, randomUUID } from "node:crypto";
import { Campaign, Contribution, CurrencyCode, PaymentGateway, Pledge, Report, User } from "../domain/types.js";
import { EmailOtpChallenge, PhoneOtpChallenge, PostgresPersistence } from "./postgres.js";

/**
 * The Maps are the request-time cache. When DATABASE_URL is configured, the
 * PostgreSQL adapter reloads and durably saves the complete state snapshot.
 * Without it the API is explicitly in ephemeral development mode.
 */
export class Store {
  users = new Map<string, User>();
  sessions = new Map<string, string>();
  campaigns = new Map<string, Campaign>();
  contributions = new Map<string, Contribution>();
  pledges = new Map<string, Pledge>();
  reports = new Map<string, Report>();
  paymentAttempts = new Map<string, { reference: string; contributionId: string; amountMinor: number; currency: CurrencyCode; provider?: PaymentGateway; providerOrderId?: string }>();
  processedWebhooks = new Set<string>();
  emailOtps = new Map<string, EmailOtpChallenge>();
  phoneOtps = new Map<string, PhoneOtpChallenge>();
  auditLog: { id: string; actorUserId: string | null; action: string; targetType: string; targetId: string; createdAt: string }[] = [];
  private persistence?: PostgresPersistence;
  private persistQueue: Promise<void> = Promise.resolve();

  get persistenceMode(): "postgres" | "memory" {
    return this.persistence ? "postgres" : "memory";
  }

  async initialize() {
    if (!process.env.DATABASE_URL) return;
    this.persistence = new PostgresPersistence(process.env.DATABASE_URL);
    try {
      const state = await this.persistence.load();
      if (state) {
        this.users = new Map(state.users);
        this.sessions = new Map(state.sessions);
        this.campaigns = new Map(state.campaigns);
        this.contributions = new Map(state.contributions);
        this.pledges = new Map(state.pledges);
        this.reports = new Map(state.reports);
        this.paymentAttempts = new Map(state.paymentAttempts);
        this.processedWebhooks = new Set(state.processedWebhooks);
        this.emailOtps = new Map(state.emailOtps ?? []);
        this.phoneOtps = new Map(state.phoneOtps ?? []);
        this.auditLog = state.auditLog;
      }
    } catch (error) {
      await this.persistence.close();
      this.persistence = undefined;
      throw error;
    }
  }

  persist() {
    if (!this.persistence) return;
    const snapshot = {
      users: [...this.users],
      sessions: [...this.sessions],
      campaigns: [...this.campaigns],
      contributions: [...this.contributions],
      pledges: [...this.pledges],
      reports: [...this.reports],
      paymentAttempts: [...this.paymentAttempts],
      processedWebhooks: [...this.processedWebhooks],
      emailOtps: [...this.emailOtps],
      phoneOtps: [...this.phoneOtps],
      auditLog: this.auditLog,
    };
    const save = this.persistQueue.then(() => this.persistence!.save(snapshot));
    this.persistQueue = save.catch(() => undefined);
    return save;
  }

  recordAudit(actorUserId: string | null, action: string, targetType: string, targetId: string) {
    this.auditLog.push({ id: randomUUID(), actorUserId, action, targetType, targetId, createdAt: new Date().toISOString() });
  }

  createUser(
    name: string,
    email: string,
    roles: User["roles"] = ["contributor", "organizer"],
    passwordHash?: string,
    phone?: string,
    gender?: User["gender"],
    acceptedRulesVersion?: string,
    acceptedRulesAt?: string,
  ): User {
    const user: User = {
      id: randomUUID(), name, email: email.toLowerCase(), roles, passwordHash,
      phone, gender, emailVerified: false, phoneVerified: false,
      acceptedRulesVersion, acceptedRulesAt,
    };
    this.users.set(user.id, user);
    return user;
  }
  createSession(userId: string): string {
    const token = randomUUID();
    this.sessions.set(this.hashSession(token), userId);
    return token;
  }
  userFromToken(token?: string): User | undefined {
    if (!token) return undefined;
    const id = this.sessions.get(this.hashSession(token.replace(/^Bearer /, "")));
    const user = id ? this.users.get(id) : undefined;
    return user?.suspended ? undefined : user;
  }
  removeSession(token: string) {
    this.sessions.delete(this.hashSession(token));
  }
  private hashSession(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }
  userByEmail(email: string): User | undefined {
    const normalized = email.toLowerCase();
    return [...this.users.values()].find((user) => user.email === normalized);
  }
}

export const store = new Store();
