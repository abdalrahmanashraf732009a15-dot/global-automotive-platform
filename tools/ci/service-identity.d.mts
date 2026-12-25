/** Types for `service-identity.mjs`. */

export interface ServiceDeclaration {
  name: string;
  image: string;
  port: string;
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
  image: 'postgres:16';
  port: '5432';
  database: 'gap_dev';
  role: 'gap';
}>;

export declare function serviceMetadataRefusal(meta: ServiceDeclaration): string | null;

export declare function declaredService(env?: NodeJS.ProcessEnv): ServiceDeclaration;

export declare function readServiceContainerAddress(meta?: ServiceDeclaration): ServiceContainer;

export declare function addressRefusal(
  observed: string | null,
  container: ServiceContainer,
): string | null;

export declare function annotate(stage: string, code: string): void;
