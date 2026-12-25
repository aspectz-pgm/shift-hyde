import type { AiActionCardPayload, RouteData, TripState } from '@exomap/shared';
import Redis from 'ioredis';

const TRIP_TTL_SECONDS = 6 * 60 * 60;
const ROUTE_CACHE_TTL_SECONDS = 120;
const ACTION_CARD_TTL_SECONDS = 120;

export interface TripStateStore {
  get(tripId: string): Promise<TripState | null>;
  set(tripId: string, state: TripState): Promise<void>;
  delete(tripId: string): Promise<void>;
  getAllActiveTripIds(): Promise<string[]>;
  getCachedRoute(cacheKey: string): Promise<RouteData | null>;
  setCachedRoute(cacheKey: string, route: RouteData, ttlSeconds?: number): Promise<void>;
  saveActionCard(tripId: string, card: AiActionCardPayload): Promise<void>;
  consumeActionCard(tripId: string, actionId: string): Promise<AiActionCardPayload | null>;
  isRedisConnected(): boolean;
  close(): Promise<void>;
}

export class RedisTripStateRepository implements TripStateStore {
  private redis: Redis | null = null;
  private redisReady = false;
  private readonly memoryTrips = new Map<string, TripState>();
  private readonly memoryRoutes = new Map<string, { route: RouteData; expiresAt: number }>();
  private readonly memoryActionCards = new Map<string, { card: AiActionCardPayload; expiresAt: number }>();

  constructor(redisUrl?: string) {
    if (redisUrl && redisUrl.trim().length > 0) {
      try {
        this.redis = new Redis(redisUrl, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          connectTimeout: 2000,
          retryStrategy: () => null
        });
        this.redis.on('ready', () => { this.redisReady = true; });
        this.redis.on('close', () => { this.redisReady = false; });
        this.redis.on('error', () => { this.redisReady = false; });
        void this.redis.connect().catch(() => { this.redisReady = false; });
      } catch {
        this.redis = null;
        this.redisReady = false;
      }
    }
  }

  isRedisConnected(): boolean {
    return this.redisReady && this.redis !== null;
  }

  async get(tripId: string): Promise<TripState | null> {
    if (this.isRedisConnected() && this.redis) {
      try {
        const raw = await this.redis.get(`exomap:trip:${tripId}`);
        if (raw) return JSON.parse(raw) as TripState;
      } catch {
        this.redisReady = false;
      }
    }
    return this.memoryTrips.get(tripId) ?? null;
  }

  async set(tripId: string, state: TripState): Promise<void> {
    this.memoryTrips.set(tripId, state);
    if (this.isRedisConnected() && this.redis) {
      try {
        await this.redis.set(`exomap:trip:${tripId}`, JSON.stringify(state), 'EX', TRIP_TTL_SECONDS);
      } catch {
        this.redisReady = false;
      }
    }
  }

  async delete(tripId: string): Promise<void> {
    this.memoryTrips.delete(tripId);
    if (this.isRedisConnected() && this.redis) {
      try {
        await this.redis.del(`exomap:trip:${tripId}`);
      } catch {
        this.redisReady = false;
      }
    }
  }

  async getAllActiveTripIds(): Promise<string[]> {
    if (this.isRedisConnected() && this.redis) {
      try {
        const keys = await this.redis.keys('exomap:trip:*');
        const redisIds = keys.map((k) => k.replace('exomap:trip:', ''));
        return Array.from(new Set([...redisIds, ...this.memoryTrips.keys()]));
      } catch {
        this.redisReady = false;
      }
    }
    return Array.from(this.memoryTrips.keys());
  }

  async getCachedRoute(cacheKey: string): Promise<RouteData | null> {
    if (this.isRedisConnected() && this.redis) {
      try {
        const raw = await this.redis.get(`exomap:route:${cacheKey}`);
        if (raw) return JSON.parse(raw) as RouteData;
      } catch {
        this.redisReady = false;
      }
    }
    const entry = this.memoryRoutes.get(cacheKey);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memoryRoutes.delete(cacheKey);
      return null;
    }
    return entry.route;
  }

  async setCachedRoute(cacheKey: string, route: RouteData, ttlSeconds = ROUTE_CACHE_TTL_SECONDS): Promise<void> {
    this.memoryRoutes.set(cacheKey, { route, expiresAt: Date.now() + ttlSeconds * 1000 });
    if (this.isRedisConnected() && this.redis) {
      try {
        await this.redis.set(`exomap:route:${cacheKey}`, JSON.stringify(route), 'EX', ttlSeconds);
      } catch {
        this.redisReady = false;
      }
    }
  }

  async saveActionCard(tripId: string, card: AiActionCardPayload): Promise<void> {
    const key = `${tripId}:${card.action_id}`;
    this.memoryActionCards.set(key, { card, expiresAt: Date.now() + ACTION_CARD_TTL_SECONDS * 1000 });
    if (this.isRedisConnected() && this.redis) {
      try {
        await this.redis.set(`exomap:action:${key}`, JSON.stringify(card), 'EX', ACTION_CARD_TTL_SECONDS);
      } catch {
        this.redisReady = false;
      }
    }
  }

  async consumeActionCard(tripId: string, actionId: string): Promise<AiActionCardPayload | null> {
    const key = `${tripId}:${actionId}`;
    if (this.isRedisConnected() && this.redis) {
      try {
        const raw = await this.redis.get(`exomap:action:${key}`);
        if (raw) {
          await this.redis.del(`exomap:action:${key}`);
          this.memoryActionCards.delete(key);
          return JSON.parse(raw) as AiActionCardPayload;
        }
      } catch {
        this.redisReady = false;
      }
    }
    const entry = this.memoryActionCards.get(key);
    this.memoryActionCards.delete(key);
    if (!entry || Date.now() > entry.expiresAt) return null;
    return entry.card;
  }

  async close(): Promise<void> {
    if (this.redis) {
      this.redis.disconnect();
      this.redis = null;
    }
    this.redisReady = false;
  }
}
