import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPECTED_FIXTURE,
  REASONS,
  fixtureIdentityRefusal,
  refusalCode,
} from './seed-catalogue-models.mjs';
import { addressRefusal, serviceMetadataRefusal } from './service-identity.mjs';

/* The fixture may only write to one database, as one role, over loopback or through the
   one container the job context named. Each refusal below names its own reason, so a run
   that stops says which condition failed rather than "not allowed". */

const expected = EXPECTED_FIXTURE;
const ok = {
  actions: 'true',
  job: 'web-build',
  database: 'gap_dev',
  role: 'gap',
  address: '127.0.0.1',
};

test('the declared target on loopback passes, with or without a resolvable container', () => {
  assert.equal(fixtureIdentityRefusal(ok), null);
  assert.equal(fixtureIdentityRefusal({ ...ok, address: '::1' }), null);
  assert.equal(
    fixtureIdentityRefusal(ok, EXPECTED_FIXTURE, { ok: true, address: '172.18.0.2' }),
    null,
  );
});

test('a run outside GitHub Actions is refused', () => {
  assert.match(fixtureIdentityRefusal({ ...ok, actions: '' }), /not a GitHub Actions run/);
  assert.match(fixtureIdentityRefusal({ ...ok, actions: 'false' }), /not a GitHub Actions run/);
});

test('any job but the declared one is refused, naming what the runner reported', () => {
  assert.match(fixtureIdentityRefusal({ ...ok, job: '' }), /only runs in the web-build job/);
  assert.match(
    fixtureIdentityRefusal({ ...ok, job: 'database' }),
    /only runs in the web-build job, and the runner reports job "database"/,
  );
});

test('a different database is refused and names both', () => {
  assert.match(
    fixtureIdentityRefusal({ ...ok, database: 'production' }, expected),
    /database "production", not the fixture database "gap_dev"/,
  );
});

test('a different role is refused and names both', () => {
  assert.match(
    fixtureIdentityRefusal({ ...ok, role: 'postgres' }, expected),
    /role "postgres", not the fixture role "gap"/,
  );
});

test("an address that is not this job's service is refused", () => {
  const container = { ok: true, address: '172.18.0.2' };
  for (const address of ['10.0.0.5', '172.20.97.219', '203.0.113.9']) {
    assert.match(
      fixtureIdentityRefusal({ ...ok, address }, expected, container),
      /neither loopback nor the address of this job's declared service container/,
    );
  }
  assert.equal(fixtureIdentityRefusal({ ...ok, address: '172.18.0.2' }, expected, container), null);
});

test('an alternative fixture path is refused before anything is read', () => {
  const takesNoPath = (argv) => argv[2] === undefined;
  assert.equal(takesNoPath(['node', 'seed-catalogue-models.mjs']), true);
  assert.equal(takesNoPath(['node', 'seed-catalogue-models.mjs', '/tmp/other.json']), false);
});

test('the service identity comes from the job context, and a missing half is a refusal', () => {
  assert.equal(
    serviceMetadataRefusal({ containerId: 'abc123', network: 'github_network_1' }),
    null,
  );
  assert.match(
    serviceMetadataRefusal({ containerId: '', network: 'n' }),
    /container id was not passed/,
  );
  assert.match(
    serviceMetadataRefusal({ containerId: 'abc', network: '' }),
    /network was not passed/,
  );
  assert.match(serviceMetadataRefusal({}), /service identity was not passed|was not passed/);
});

test('each refusal maps to one fixed reason code, and none of them carries a value', () => {
  assert.equal(refusalCode(ok), null);
  assert.equal(refusalCode({ ...ok, actions: '' }), REASONS.NOT_ACTIONS);
  assert.equal(refusalCode({ ...ok, job: 'database' }), REASONS.WRONG_JOB);
  assert.equal(
    refusalCode({ ...ok, address: '172.18.0.9' }, EXPECTED_FIXTURE, {
      ok: true,
      address: '172.18.0.2',
    }),
    REASONS.NOT_LOOPBACK,
  );
  assert.equal(
    refusalCode({ ...ok, address: '172.18.0.2' }, EXPECTED_FIXTURE, { ok: false, reason: 'x' }),
    REASONS.SERVICE_UNRESOLVED,
  );
  assert.equal(refusalCode({ ...ok, database: 'production' }), REASONS.WRONG_DATABASE);
  assert.equal(refusalCode({ ...ok, role: 'postgres' }), REASONS.WRONG_ROLE);
  for (const code of Object.values(REASONS)) {
    assert.match(code, /^[a-z_]+$/, 'a code is a fixed token, never a message with values in it');
  }
});

test("the address rule: loopback, or this job's own service container", () => {
  const container = { ok: true, address: '172.18.0.2', network: 'github_network_1' };

  assert.equal(addressRefusal('127.0.0.1', container), null);
  assert.equal(
    addressRefusal('::1', { ok: false, reason: 'x' }),
    null,
    'loopback needs no container',
  );
  assert.equal(addressRefusal('172.18.0.2', container), null, "the job's own container address");
  assert.match(
    addressRefusal('172.18.0.9', container),
    /neither loopback nor the address of this job's declared service container/,
  );
  assert.match(
    addressRefusal('172.18.0.2', { ok: false, reason: 'service_network_not_attached' }),
    /could not be identified \(service_network_not_attached\)/,
  );
  assert.match(addressRefusal(null, { ok: false, reason: 'y' }), /could not be identified/);
});

test('the container check matches the network by its own id, from one inspect in JSON', async () => {
  const { readServiceContainerAddress } = await import('./service-identity.mjs');
  const meta = { containerId: 'runner-container-id', network: 'github_network_1' };

  const runner = (answers) => {
    const calls = [];
    const run = (cmd, args) => {
      calls.push([cmd, ...args]);
      const answer = answers.shift();
      if (answer instanceof Error) throw answer;
      return answer;
    };
    return { run, calls };
  };

  const containerJson = (networkId = 'net-id-abc', ip = '172.18.0.2', key = 'github_network_1') =>
    JSON.stringify([
      {
        Id: 'runner-container-id',
        NetworkSettings: { Networks: { [key]: { NetworkID: networkId, IPAddress: ip } } },
      },
    ]);

  {
    const { run, calls } = runner([containerJson(), JSON.stringify([{ Id: 'net-id-abc' }])]);
    assert.deepEqual(readServiceContainerAddress(meta, run), {
      ok: true,
      address: '172.18.0.2',
      networkId: 'net-id-abc',
    });
    assert.deepEqual(calls[0], ['docker', 'inspect', 'runner-container-id']);
    assert.deepEqual(calls[1], ['docker', 'inspect', 'github_network_1']);
    assert.ok(!calls.some((call) => call.includes('ps')), 'no listing, no candidate selection');
  }

  // A key that carries the same name on a different NetworkID: the inspect succeeds, and
  // the match itself is what refuses.
  {
    const { run } = runner([
      containerJson('net-id-DIFFERENT'),
      JSON.stringify([{ Id: 'net-id-abc' }]),
    ]);
    assert.deepEqual(readServiceContainerAddress(meta, run), {
      ok: false,
      reason: 'service_network_not_attached',
    });
  }

  // A container whose .Id is not the one the job context named: again the match refuses.
  {
    const wrong = JSON.stringify([
      {
        Id: 'some-other-container',
        NetworkSettings: { Networks: { n: { NetworkID: 'net-id-abc', IPAddress: '172.18.0.2' } } },
      },
    ]);
    const { run } = runner([wrong, JSON.stringify([{ Id: 'net-id-abc' }])]);
    assert.deepEqual(readServiceContainerAddress(meta, run), {
      ok: false,
      reason: 'service_container_id_mismatch',
    });
  }

  // Two attachments on the same network id.
  {
    const two = JSON.stringify([
      {
        Id: 'runner-container-id',
        NetworkSettings: {
          Networks: {
            a: { NetworkID: 'net-id-abc', IPAddress: '172.18.0.2' },
            b: { NetworkID: 'net-id-abc', IPAddress: '172.18.0.3' },
          },
        },
      },
    ]);
    const { run } = runner([two, JSON.stringify([{ Id: 'net-id-abc' }])]);
    assert.deepEqual(readServiceContainerAddress(meta, run), {
      ok: false,
      reason: 'service_network_ambiguous',
    });
  }

  // Attached with no address, and with something that is not an address.
  for (const [ip, reason] of [
    ['', 'service_container_has_no_address'],
    ['not-an-ip', 'service_address_invalid'],
  ]) {
    const { run } = runner([
      containerJson('net-id-abc', ip),
      JSON.stringify([{ Id: 'net-id-abc' }]),
    ]);
    assert.deepEqual(readServiceContainerAddress(meta, run), { ok: false, reason });
  }

  // An inspect that is not exactly one object is not an answer.
  for (const body of ['[]', '[{"Id":"a"},{"Id":"b"}]', '"a string"']) {
    const { run } = runner([body]);
    assert.deepEqual(readServiceContainerAddress(meta, run), {
      ok: false,
      reason: 'service_container_not_readable',
    });
  }

  // The network reference cannot be resolved.
  {
    const { run } = runner([containerJson(), new Error('no such network')]);
    assert.deepEqual(readServiceContainerAddress(meta, run), {
      ok: false,
      reason: 'service_network_not_readable',
    });
  }

  // Missing identity never reaches docker.
  {
    const { run, calls } = runner([]);
    assert.deepEqual(readServiceContainerAddress({ containerId: '', network: '' }, run), {
      ok: false,
      reason: 'service_metadata_invalid',
      detail: 'the service container id was not passed to this step',
    });
    assert.equal(calls.length, 0);
  }
});
