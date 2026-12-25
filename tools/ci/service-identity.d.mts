/** Types for `service-identity.mjs`. */

export interface ServiceIdentity {
  /** The service container's id, from the job context. */
  containerId: string;
  /** The network that container is attached to, from the job context. */
  network: string;
}

export interface ServiceContainer {
  ok: boolean;
  address?: string;
  network?: string;
  reason?: string;
  detail?: string;
}

export declare const SERVICE: Readonly<{
  name: 'postgres';
  database: 'gap_dev';
  role: 'gap';
}>;

export declare function serviceMetadataRefusal(meta: ServiceIdentity): string | null;

export declare function declaredService(env?: NodeJS.ProcessEnv): ServiceIdentity;

export declare function readServiceContainerAddress(meta?: ServiceIdentity): ServiceContainer;

export declare function addressRefusal(
  observed: string | null,
  container: ServiceContainer,
): string | null;

export declare function annotate(stage: string, code: string): void;
