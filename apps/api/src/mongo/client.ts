import type { DatabaseStatus } from "@mongoguard/shared";
import { MongoClient } from "mongodb";
import type { AppConfig } from "../config.js";

export interface LiveSnapshot {
  uptimeSec: number;
  databases: DatabaseStatus[];
  totalStorageMb: number;
  opsPerSec: number;
  queryVolume: number;
  currentOperations: number;
}

interface OpsSample {
  totalOps: number;
  sampledAtMs: number;
}

export interface CollectionInventory {
  name: string;
  documents: number;
  storageSizeMb: number;
  indexCount: number;
}

export interface DatabaseInventory extends DatabaseStatus {
  collectionsDetail: CollectionInventory[];
}

export interface RuntimeMongoConfig {
  mongoUri: string;
  mongoDbName: string;
  mongoConnector: "uri" | "direct" | "none";
  simulationMode: boolean;
}

export class MongoConnectionManager {
  private client: MongoClient | null = null;
  private connected = false;
  private stateMessage = "MongoDB connection not initialized.";
  private lastOpsSample: OpsSample | null = null;
  private runtimeConfig: RuntimeMongoConfig;
  private readonly pollingMs: number;

  public constructor(config: AppConfig) {
    this.pollingMs = config.pollingMs;
    this.runtimeConfig = {
      mongoUri: config.mongoUri,
      mongoDbName: config.mongoDbName,
      mongoConnector: config.mongoConnector,
      simulationMode: config.simulationMode
    };
  }

  public getClient(): MongoClient | null {
    return this.client;
  }

  public getDatabaseName(): string {
    return this.runtimeConfig.mongoDbName;
  }

  public getRuntimeConfig(): RuntimeMongoConfig {
    return { ...this.runtimeConfig };
  }

  public async applyRuntimeConfig(nextConfig: Partial<RuntimeMongoConfig>): Promise<void> {
    const previous = { ...this.runtimeConfig };

    this.runtimeConfig = {
      ...this.runtimeConfig,
      ...nextConfig,
      mongoUri:
        nextConfig.mongoUri !== undefined
          ? nextConfig.mongoUri.trim()
          : this.runtimeConfig.mongoUri,
      mongoDbName:
        nextConfig.mongoDbName?.trim() || this.runtimeConfig.mongoDbName
    };

    const reconnectRequired =
      previous.mongoUri !== this.runtimeConfig.mongoUri ||
      previous.simulationMode !== this.runtimeConfig.simulationMode ||
      previous.mongoConnector !== this.runtimeConfig.mongoConnector;

    if (reconnectRequired) {
      await this.disconnect();
      await this.connect();
      return;
    }

    if (previous.mongoDbName !== this.runtimeConfig.mongoDbName && this.connected) {
      this.stateMessage = `Connected to MongoDB successfully via ${this.runtimeConfig.mongoConnector} connector (db: ${this.runtimeConfig.mongoDbName}).`;
    }
  }

  public async connect(): Promise<void> {
    if (this.connected && this.client) {
      return;
    }

    if (this.runtimeConfig.simulationMode) {
      this.connected = false;
      this.stateMessage =
        this.runtimeConfig.mongoConnector === "none"
          ? "Simulation mode enabled. No MongoDB connector is configured."
          : "Simulation mode enabled. Live MongoDB polling is bypassed.";
      return;
    }

    if (!this.runtimeConfig.mongoUri) {
      this.connected = false;
      this.stateMessage =
        "MongoDB connector is not configured. Set MONGODB_URI or MONGODB_HOST/MONGODB_PORT, or enable SIMULATION_MODE.";
      return;
    }

    try {
      if (this.client) {
        await this.client.close();
      }

      this.client = new MongoClient(this.runtimeConfig.mongoUri);
      await this.client.connect();
      this.connected = true;
      this.lastOpsSample = null;
      this.stateMessage = `Connected to MongoDB successfully via ${this.runtimeConfig.mongoConnector} connector (db: ${this.runtimeConfig.mongoDbName}).`;
    } catch (error) {
      this.connected = false;
      this.stateMessage = `MongoDB connect failed: ${(error as Error).message}`;
      this.client = null;
    }
  }

  public async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
    }
    this.client = null;
    this.connected = false;
    this.lastOpsSample = null;
    if (!this.runtimeConfig.simulationMode) {
      this.stateMessage = "MongoDB connection closed.";
    }
  }

  public getConnectionStatus() {
    if (this.connected) {
      return {
        connected: true,
        state: "connected" as const,
        message: this.stateMessage
      };
    }

    return {
      connected: false,
      state: this.runtimeConfig.simulationMode
        ? ("degraded" as const)
        : ("disconnected" as const),
      message: this.stateMessage
    };
  }

  public async collectSnapshot(dbName = this.runtimeConfig.mongoDbName): Promise<LiveSnapshot | null> {
    if (!this.connected || !this.client) {
      return null;
    }

    try {
      const adminDb = this.client.db("admin").admin();

      let serverStatus: Record<string, unknown> | null = null;
      try {
        serverStatus = (await adminDb.serverStatus()) as Record<string, unknown>;
      } catch (error) {
        this.stateMessage = `Connected to MongoDB (limited privileges): ${(error as Error).message}`;
      }

      let listedDatabases: { databases?: Array<{ name?: string }> } = {};
      try {
        listedDatabases = (await adminDb.command({ listDatabases: 1 })) as {
          databases?: Array<{ name?: string }>;
        };
      } catch {
        // Continue with fallback database stats below.
      }

      const databases: DatabaseStatus[] = [];

      for (const dbInfo of listedDatabases.databases ?? []) {
        try {
          const database = this.client.db(String(dbInfo.name));
          const stats = await database.stats();

          databases.push({
            name: String(dbInfo.name),
            collections: Number(stats.collections ?? 0),
            documents: Number(stats.objects ?? 0),
            storageSizeMb: Number(((stats.storageSize ?? 0) / (1024 * 1024)).toFixed(2)),
            indexCount: Number(stats.indexes ?? 0)
          });
        } catch {
          // Skip databases the current user cannot access.
        }
      }

      // Fallback: if listDatabases yielded no accessible DB stats, use configured DB only.
      if (!databases.length) {
        const fallbackDb = this.client.db(dbName);
        const fallbackStats = await fallbackDb.stats();
        databases.push({
          name: dbName,
          collections: Number(fallbackStats.collections ?? 0),
          documents: Number(fallbackStats.objects ?? 0),
          storageSizeMb: Number(((fallbackStats.storageSize ?? 0) / (1024 * 1024)).toFixed(2)),
          indexCount: Number(fallbackStats.indexes ?? 0)
        });
      }

      const globalLock = serverStatus?.globalLock as { currentQueue?: { total?: number } } | undefined;
      let currentOperations = Number(globalLock?.currentQueue?.total ?? 0);

      if (!Number.isFinite(currentOperations) || currentOperations < 0) {
        currentOperations = 0;
      }

      if (currentOperations === 0) {
        currentOperations = await this.collectCurrentOperationsCount();
      }

      const opcounters = serverStatus?.opcounters as Record<string, unknown> | undefined;

      let opsPerSec = 0;
      if (opcounters) {
        const totalOps =
          Number(opcounters.insert ?? 0) +
          Number(opcounters.query ?? 0) +
          Number(opcounters.update ?? 0) +
          Number(opcounters.delete ?? 0) +
          Number(opcounters.command ?? 0);

        opsPerSec = this.calculateOpsPerSecond(totalOps);
      } else {
        // With limited privileges we may not get opcounters; use active-op count as a rough proxy.
        opsPerSec = Number((Math.max(1, currentOperations) * 1.5).toFixed(2));
      }

      const totalStorageMb = databases.reduce((acc, db) => acc + db.storageSizeMb, 0);

      if (serverStatus) {
        this.stateMessage = `Connected to MongoDB successfully via ${this.runtimeConfig.mongoConnector} connector (db: ${dbName}).`;
      }

      return {
        uptimeSec: Number((serverStatus?.uptime as number | undefined) ?? 0),
        databases,
        totalStorageMb: Number(totalStorageMb.toFixed(2)),
        opsPerSec: Number(Math.max(0, opsPerSec).toFixed(2)),
        queryVolume: Math.max(0, Math.round(opsPerSec * (this.pollingMs / 1000))),
        currentOperations
      };
    } catch (error) {
      this.stateMessage = `MongoDB snapshot failed: ${(error as Error).message}`;
      return null;
    }
  }

  public async collectDatabaseInventory(collectionLimit = 8): Promise<DatabaseInventory[] | null> {
    if (!this.connected || !this.client) {
      return null;
    }

    const normalizedLimit = Math.min(Math.max(collectionLimit, 1), 25);

    try {
      const adminDb = this.client.db("admin").admin();
      const listedDatabases = (await adminDb.command({ listDatabases: 1 })) as {
        databases?: Array<{ name?: string }>;
      };

      const inventory: DatabaseInventory[] = [];

      for (const dbInfo of listedDatabases.databases ?? []) {
        const dbName = String(dbInfo.name ?? "");
        if (!dbName) continue;

        const details = await this.collectSingleDatabaseInventory(dbName, normalizedLimit);
        if (details) {
          inventory.push(details);
        }
      }

      if (!inventory.length) {
        const fallback = await this.collectSingleDatabaseInventory(
          this.runtimeConfig.mongoDbName,
          normalizedLimit
        );
        if (fallback) {
          inventory.push(fallback);
        }
      }

      return inventory.sort((a, b) => b.storageSizeMb - a.storageSizeMb);
    } catch (error) {
      this.stateMessage = `MongoDB inventory failed: ${(error as Error).message}`;
      return null;
    }
  }

  private async collectCurrentOperationsCount(): Promise<number> {
    if (!this.client) return 0;

    try {
      const result = (await this.client.db("admin").command({
        currentOp: 1,
        active: true
      })) as { inprog?: unknown[] };

      return Array.isArray(result.inprog) ? result.inprog.length : 0;
    } catch {
      return 0;
    }
  }

  private calculateOpsPerSecond(totalOps: number): number {
    const nowMs = Date.now();

    if (!this.lastOpsSample) {
      this.lastOpsSample = { totalOps, sampledAtMs: nowMs };
      return 0;
    }

    const elapsedSec = (nowMs - this.lastOpsSample.sampledAtMs) / 1000;
    if (elapsedSec <= 0) {
      return 0;
    }

    const deltaOps = totalOps - this.lastOpsSample.totalOps;
    this.lastOpsSample = { totalOps, sampledAtMs: nowMs };
    return deltaOps / elapsedSec;
  }

  private async collectSingleDatabaseInventory(
    dbName: string,
    collectionLimit: number
  ): Promise<DatabaseInventory | null> {
    if (!this.client) return null;

    try {
      const database = this.client.db(dbName);
      const stats = await database.stats();

      let collectionDescriptors: Array<{ name?: string }> = [];
      try {
        collectionDescriptors = (await database
          .listCollections({}, { nameOnly: true })
          .toArray()) as Array<{ name?: string }>;
      } catch {
        collectionDescriptors = [];
      }

      const collectionStats: CollectionInventory[] = [];
      const inspectionList = collectionDescriptors.slice(0, Math.max(collectionLimit * 4, collectionLimit));

      for (const descriptor of inspectionList) {
        const collectionName = String(descriptor.name ?? "");
        if (!collectionName) continue;

        try {
          const details = (await database.command({ collStats: collectionName })) as {
            count?: number;
            storageSize?: number;
            nindexes?: number;
          };

          collectionStats.push({
            name: collectionName,
            documents: Number(details.count ?? 0),
            storageSizeMb: Number(((details.storageSize ?? 0) / (1024 * 1024)).toFixed(2)),
            indexCount: Number(details.nindexes ?? 0)
          });
        } catch {
          // Skip collections without collStats access.
        }
      }

      collectionStats.sort((a, b) => b.storageSizeMb - a.storageSizeMb);

      return {
        name: dbName,
        collections: Number(stats.collections ?? collectionDescriptors.length ?? 0),
        documents: Number(stats.objects ?? 0),
        storageSizeMb: Number(((stats.storageSize ?? 0) / (1024 * 1024)).toFixed(2)),
        indexCount: Number(stats.indexes ?? 0),
        collectionsDetail: collectionStats.slice(0, collectionLimit)
      };
    } catch {
      return null;
    }
  }
}
