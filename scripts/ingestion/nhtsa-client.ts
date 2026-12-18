/**
 * A small client for the NHTSA vPIC API, the one source this pipeline is allowed to take vehicle
 * facts from. It caches every response on disk and spaces its calls out, so re-running an
 * ingestion costs the API nothing.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE_URL = 'https://vpic.nhtsa.dot.gov/api/vehicles';

export interface Make {
  makeId: number;
  makeName: string;
}

export interface Model {
  makeId: number;
  makeName: string;
  modelName: string;
  modelYear: number;
}

export interface NhtsaClientOptions {
  timeoutMs?: number;
  retries?: number;
  /** Minimum gap between two calls, in milliseconds. vPIC asks for a handful per second. */
  minIntervalMs?: number;
  cacheDir?: string;
  userAgent?: string;
}

interface VpicEnvelope {
  Count?: number;
  Message?: string;
  Results?: unknown[];
}

export class NhtsaClient {
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly minIntervalMs: number;
  private readonly cacheDir: string;
  private readonly userAgent: string;
  private lastCallAt = 0;
  /** How many calls actually went out over the network, and how many came from the cache. */
  readonly stats = { network: 0, cached: 0 };

  constructor(options: NhtsaClientOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.retries = options.retries ?? 3;
    this.minIntervalMs = options.minIntervalMs ?? 150;
    this.cacheDir = options.cacheDir ?? join(tmpdir(), 'gap-nhtsa-cache');
    this.userAgent =
      options.userAgent ?? 'global-automotive-platform/0.2 (data ingestion; contact: repo owner)';
  }

  async makesForVehicleType(vehicleType = 'car'): Promise<Make[]> {
    const results = await this.get<Record<string, unknown>>(
      `GetMakesForVehicleType/${encodeURIComponent(vehicleType)}`,
    );
    return results
      .map((row) => ({
        makeId: Number(row.MakeId),
        makeName: String(row.MakeName ?? '').trim(),
      }))
      .filter((make) => Number.isFinite(make.makeId) && make.makeName.length > 0);
  }

  /**
   * Every make vPIC publishes, across all vehicle types (`GetAllMakes`): around twelve thousand
   * rows, each carrying a make id and a name and nothing else. `ingest-all-makes.ts` writes them.
   */
  async allMakes(): Promise<Make[]> {
    const results = await this.get<Record<string, unknown>>('GetAllMakes');
    return results
      .map((row) => ({
        makeId: Number(row.Make_ID ?? row.MakeId),
        makeName: String(row.Make_Name ?? row.MakeName ?? '').trim(),
      }))
      .filter((make) => Number.isFinite(make.makeId) && make.makeName.length > 0);
  }

  async modelsForMakeYear(make: string, modelYear: number): Promise<Model[]> {
    const results = await this.get<Record<string, unknown>>(
      `GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${modelYear}`,
    );
    return results
      .map((row) => ({
        makeId: Number(row.Make_ID ?? row.MakeId),
        makeName: String(row.Make_Name ?? make).trim(),
        modelName: String(row.Model_Name ?? '').trim(),
        modelYear,
      }))
      .filter((model) => model.modelName.length > 0);
  }

  private async get<T extends Record<string, unknown>>(path: string): Promise<T[]> {
    const url = `${BASE_URL}/${path}?format=json`;
    const cached = await this.readCache(url);
    if (cached) {
      this.stats.cached += 1;
      return cached as T[];
    }
    const body = await this.fetchWithRetry(url);
    const envelope = JSON.parse(body) as VpicEnvelope;
    if (!Array.isArray(envelope.Results)) {
      throw new Error(`vPIC returned no Results for ${url}: ${envelope.Message ?? 'no message'}`);
    }
    this.stats.network += 1;
    await this.writeCache(url, body);
    return envelope.Results as T[];
  }

  private async fetchWithRetry(url: string): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.retries; attempt += 1) {
      await this.waitForSlot();
      try {
        const response = await fetch(url, {
          headers: { 'user-agent': this.userAgent, accept: 'application/json' },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} from ${url}`);
        }
        return await response.text();
      } catch (error) {
        lastError = error;
        const backoff = 400 * attempt;
        process.stderr.write(`vPIC call failed (attempt ${attempt}/${this.retries}): ${url}\n`);
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }
    throw lastError instanceof Error ? lastError : new Error(`vPIC call failed: ${url}`);
  }

  private async waitForSlot(): Promise<void> {
    const wait = this.lastCallAt + this.minIntervalMs - Date.now();
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    this.lastCallAt = Date.now();
  }

  private cachePath(url: string): string {
    const digest = createHash('sha256').update(url).digest('hex').slice(0, 32);
    return join(this.cacheDir, `${digest}.json`);
  }

  private async readCache(url: string): Promise<unknown[] | null> {
    try {
      const raw = await readFile(this.cachePath(url), 'utf8');
      const parsed = JSON.parse(raw) as { Results?: unknown[] };
      return Array.isArray(parsed.Results) ? parsed.Results : null;
    } catch {
      return null;
    }
  }

  private async writeCache(url: string, body: string): Promise<void> {
    await mkdir(this.cacheDir, { recursive: true });
    await writeFile(this.cachePath(url), body, 'utf8');
  }
}
