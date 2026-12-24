const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../models/user');
const ClothingItem = require('../models/clothingItem');
const { JWT_SECRET } = require('../utils/config');

const databaseName = `wtwr_test_${process.pid}_${Date.now()}`;
let server;
let baseUrl;

const request = async (method, path, data, token, authorization) => {
  const response = await global.fetch(baseUrl + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(authorization ? { Authorization: authorization } : {}),
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  return { status: response.status, body: await response.json() };
};

const alice = {
  name: 'Alice',
  avatar: 'https://example.com/alice.png',
  email: 'alice@example.com',
  password: 'alice-test-password',
};
const bob = {
  name: 'Bob',
  avatar: 'https://example.com/bob.png',
  email: 'bob@example.com',
  password: 'bob-test-password',
};
let aliceId;
let bobId;
let aliceToken;
let bobToken;
let itemId;
const itemData = {
  name: 'Rain Jacket',
  weather: 'warm',
  imageUrl: 'https://example.com/jacket.png',
};

before(async () => {
  await mongoose.connect(
    process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017',
    {
      dbName: databaseName,
      serverSelectionTimeoutMS: 5000,
    }
  );
  await User.init();
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', resolve);
    server.on('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => {
      server.close(resolve);
    });
  }
  // Only the uniquely named database created by this test is removed.
  if (
    mongoose.connection.readyState === 1 &&
    mongoose.connection.name === databaseName
  ) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

test('signup creates two users, securely hashes passwords, and hides them', async () => {
  const created = await request('POST', '/signup', alice);
  assert.equal(created.status, 201);
  assert.equal(created.body.email, alice.email);
  assert.equal(created.body.name, alice.name);
  assert.equal(created.body.password, undefined);
  aliceId = created.body._id;

  const stored = await User.findById(aliceId).select('+password');
  assert.notEqual(stored.password, alice.password);
  assert.equal(await bcrypt.compare(alice.password, stored.password), true);
  assert.equal((await User.findById(aliceId)).password, undefined);

  const second = await request('POST', '/signup', bob);
  assert.equal(second.status, 201);
  assert.equal(second.body.password, undefined);
  bobId = second.body._id;
  assert.notEqual(aliceId, bobId);
});

test('signup rejects duplicate email and invalid or absent user data', async () => {
  assert.equal((await request('POST', '/signup', alice)).status, 409);
  const invalidCases = [
    { email: 'invalid' },
    { email: undefined },
    { password: undefined },
    { password: '' },
    { password: 123 },
    { password: 'a'.repeat(73) },
    { name: 'X' },
    { avatar: 'invalid' },
    { name: undefined },
    { avatar: undefined },
  ];
  await Promise.all(
    invalidCases.map(async (override) => {
      const result = await request('POST', '/signup', {
        ...alice,
        email: 'different@example.com',
        ...override,
      });
      assert.equal(result.status, 400);
      assert.equal(typeof result.body.message, 'string');
    })
  );
});

test('signin authenticates both users and returns signed seven-day JWTs', async () => {
  const signedIn = await request('POST', '/signin', {
    email: alice.email,
    password: alice.password,
  });
  assert.equal(signedIn.status, 200);
  assert.deepEqual(Object.keys(signedIn.body), ['token']);
  aliceToken = signedIn.body.token;
  const payload = jwt.verify(aliceToken, JWT_SECRET);
  assert.equal(payload._id, aliceId);
  assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);

  const second = await request('POST', '/signin', {
    email: bob.email,
    password: bob.password,
  });
  assert.equal(second.status, 200);
  bobToken = second.body.token;
  assert.equal(jwt.verify(bobToken, JWT_SECRET)._id, bobId);
});

test('signin returns 401 for wrong credentials and 400 for missing fields', async () => {
  const wrong = await request('POST', '/signin', {
    email: alice.email,
    password: 'wrong',
  });
  const unknown = await request('POST', '/signin', {
    email: 'unknown@example.com',
    password: 'wrong',
  });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
  assert.equal(
    (await request('POST', '/signin', { email: alice.email })).status,
    400
  );
  assert.equal(
    (await request('POST', '/signin', { email: { $ne: null }, password: 'x' }))
      .status,
    400
  );
});

test('items listing is public; protected endpoints require a valid Bearer JWT', async () => {
  assert.equal((await request('GET', '/items')).status, 200);
  const missingId = String(new mongoose.Types.ObjectId());
  const protectedRoutes = [
    ['GET', '/users/me'],
    ['PATCH', '/users/me'],
    ['POST', '/items'],
    ['DELETE', `/items/${missingId}`],
    ['PUT', `/items/${missingId}/likes`],
    ['DELETE', `/items/${missingId}/likes`],
  ];
  await Promise.all(
    protectedRoutes.map(async ([method, path]) => {
      assert.equal((await request(method, path)).status, 401);
    })
  );

  const expired = jwt.sign({ _id: aliceId }, JWT_SECRET, { expiresIn: -1 });
  const invalidId = jwt.sign({ _id: 'not-an-id' }, JWT_SECRET);
  const unsigned = jwt.sign({ _id: aliceId }, 'different-secret');
  await Promise.all(
    [expired, invalidId, unsigned, 'bogus'].map(async (token) => {
      assert.equal(
        (await request('GET', '/users/me', undefined, token)).status,
        401
      );
    })
  );
  assert.equal(
    (await request('GET', '/users/me', undefined, undefined, 'Basic invalid'))
      .status,
    401
  );
});

test('current user returns only the authenticated account without password', async () => {
  const me = await request('GET', '/users/me', undefined, aliceToken);
  assert.equal(me.status, 200);
  assert.equal(me.body._id, aliceId);
  assert.equal(me.body.email, alice.email);
  assert.equal(me.body.password, undefined);
  const second = await request('GET', '/users/me', undefined, bobToken);
  assert.equal(second.body._id, bobId);
  assert.equal(second.body.password, undefined);
});

test('profile update validates fields and cannot modify email or password', async () => {
  const updated = await request(
    'PATCH',
    '/users/me',
    {
      name: 'Alice Updated',
      avatar: 'https://example.com/new-avatar.png',
      email: 'hijacked@example.com',
      password: 'changed',
      _id: bobId,
    },
    aliceToken
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.body.name, 'Alice Updated');
  assert.equal(updated.body.avatar, 'https://example.com/new-avatar.png');
  assert.equal(updated.body.email, alice.email);
  assert.equal(updated.body._id, aliceId);
  assert.equal(updated.body.password, undefined);
  const original = await User.findById(aliceId).select('+password');
  assert.equal(await bcrypt.compare(alice.password, original.password), true);
  assert.equal((await User.findById(bobId)).name, bob.name);
  assert.equal(
    (await request('PATCH', '/users/me', { name: 'X' }, aliceToken)).status,
    400
  );
  assert.equal(
    (await request('PATCH', '/users/me', { avatar: 'bad' }, aliceToken)).status,
    400
  );
  assert.equal(
    (await request('PATCH', '/users/me', {}, aliceToken)).status,
    400
  );
});

test('nonexistent current user returns 404 and removed Sprint 12 routes are unavailable', async () => {
  const missingToken = jwt.sign(
    { _id: String(new mongoose.Types.ObjectId()) },
    JWT_SECRET
  );
  assert.equal(
    (await request('GET', '/users/me', undefined, missingToken)).status,
    404
  );
  assert.equal(
    (await request('PATCH', '/users/me', { name: 'New Name' }, missingToken))
      .status,
    404
  );
  assert.equal(
    (await request('GET', '/users', undefined, aliceToken)).status,
    404
  );
  assert.equal(
    (await request('POST', '/users', alice, aliceToken)).status,
    404
  );
  assert.equal(
    (await request('GET', `/users/${aliceId}`, undefined, aliceToken)).status,
    404
  );
});

test('items creation uses JWT owner, not a supplied ID, and listing is public', async () => {
  const created = await request(
    'POST',
    '/items',
    { ...itemData, owner: bobId },
    aliceToken
  );
  assert.equal(created.status, 201);
  assert.equal(created.body.owner, aliceId);
  assert.deepEqual(created.body.likes, []);
  assert.ok(created.body.createdAt);
  itemId = created.body._id;
  const items = await request('GET', '/items');
  assert.equal(items.status, 200);
  assert.ok(items.body.some((item) => item._id === itemId));
});

test('item validation rejects invalid name, weather and URL', async () => {
  await Promise.all(
    [{ name: 'X' }, { weather: 'rainy' }, { imageUrl: 'invalid' }].map(
      async (override) => {
        assert.equal(
          (
            await request(
              'POST',
              '/items',
              { ...itemData, ...override },
              aliceToken
            )
          ).status,
          400
        );
      }
    )
  );
});

test('likes are idempotent and each user can remove only their own like', async () => {
  const path = `/items/${itemId}/likes`;
  const first = await request('PUT', path, undefined, aliceToken);
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.likes, [aliceId]);
  const repeated = await request('PUT', path, undefined, aliceToken);
  assert.deepEqual(repeated.body.likes, [aliceId]);
  const both = await request('PUT', path, undefined, bobToken);
  assert.deepEqual(new Set(both.body.likes), new Set([aliceId, bobId]));
  const removed = await request('DELETE', path, undefined, bobToken);
  assert.deepEqual(removed.body.likes, [aliceId]);
  const repeatedRemoval = await request('DELETE', path, undefined, bobToken);
  assert.deepEqual(repeatedRemoval.body.likes, [aliceId]);
  const empty = await request('DELETE', path, undefined, aliceToken);
  assert.deepEqual(empty.body.likes, []);
});

test('only the item owner can delete an item', async () => {
  const path = `/items/${itemId}`;
  assert.equal(
    (await request('DELETE', path, undefined, bobToken)).status,
    403
  );
  assert.ok(await ClothingItem.findById(itemId));
  assert.equal(
    (await request('DELETE', path, undefined, aliceToken)).status,
    200
  );
  assert.equal(await ClothingItem.findById(itemId), null);
  assert.equal(
    (await request('DELETE', path, undefined, aliceToken)).status,
    404
  );
});

test('invalid or nonexistent item IDs return 400 and 404 respectively', async () => {
  const missingId = String(new mongoose.Types.ObjectId());
  const routes = [
    ['DELETE', ''],
    ['PUT', '/likes'],
    ['DELETE', '/likes'],
  ];
  await Promise.all(
    routes.map(async ([method, suffix]) => {
      assert.equal(
        (await request(method, `/items/bad-id${suffix}`, undefined, aliceToken))
          .status,
        400
      );
      assert.equal(
        (
          await request(
            method,
            `/items/${missingId}${suffix}`,
            undefined,
            aliceToken
          )
        ).status,
        404
      );
    })
  );
});

test('CORS preflight works without authentication', async () => {
  const result = await global.fetch(`${baseUrl}/items`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:3000',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  assert.equal(result.status, 204);
  assert.equal(result.headers.get('access-control-allow-origin'), '*');
  assert.match(
    result.headers.get('access-control-allow-headers'),
    /authorization/i
  );
});

test('unknown endpoint and malformed JSON return JSON error responses', async () => {
  const result = await request('GET', '/not-a-route', undefined, aliceToken);
  assert.equal(result.status, 404);
  assert.deepEqual(result.body, { message: 'Requested resource not found' });

  const malformed = await global.fetch(`${baseUrl}/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.equal(typeof (await malformed.json()).message, 'string');
});

test('unexpected database problems return a generic 500 response', async (t) => {
  t.mock.method(User, 'findById', () => {
    throw new Error('Unexpected database failure');
  });
  // Express handles a synchronous controller failure via the JSON error middleware.
  const result = await request('GET', '/users/me', undefined, aliceToken);
  assert.equal(result.status, 500);
  assert.deepEqual(result.body, {
    message: 'An error has occurred on the server.',
  });
});
