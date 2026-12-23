const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/user');
const ClothingItem = require('../models/clothingItem');

const databaseName = `wtwr_test_${process.pid}_${Date.now()}`;
let server;
let baseUrl;
let userId;
let itemId;

const request = async (method, path, data) => {
  const response = await global.fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  return { status: response.status, body: await response.json() };
};

before(async () => {
  await mongoose.connect(`mongodb://127.0.0.1:27017/${databaseName}`, {
    serverSelectionTimeoutMS: 5000,
  });
  await User.create({
    _id: '5d8b8592978f8bd833ca8133',
    name: 'Test User',
    avatar: 'https://example.com/avatar.png',
  });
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

test('users: create, list and retrieve an individual user', async () => {
  const created = await request('POST', '/users', {
    name: 'Elise',
    avatar: 'https://example.com/elise.png',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Elise');
  userId = created.body._id;

  const list = await request('GET', '/users');
  assert.equal(list.status, 200);
  assert.ok(list.body.some((user) => user._id === userId));

  const detail = await request('GET', `/users/${userId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body._id, userId);
});

test('users: malformed input and nonexistent resources', async () => {
  const invalid = await request('POST', '/users', {
    name: 'X',
    avatar: 'invalid',
  });
  assert.equal(invalid.status, 400);
  assert.equal(typeof invalid.body.message, 'string');

  const malformed = await request('GET', '/users/invalid-id');
  assert.equal(malformed.status, 400);

  const absent = await request(
    'GET',
    `/users/${new mongoose.Types.ObjectId()}`
  );
  assert.equal(absent.status, 404);
});

test('items: create and list a validated clothing item', async () => {
  const created = await request('POST', '/items', {
    name: 'Rain Jacket',
    weather: 'warm',
    imageUrl: 'https://example.com/jacket.png',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Rain Jacket');
  assert.equal(created.body.owner, '5d8b8592978f8bd833ca8133');
  assert.deepEqual(created.body.likes, []);
  assert.ok(created.body.createdAt);
  itemId = created.body._id;

  const list = await request('GET', '/items');
  assert.equal(list.status, 200);
  assert.ok(list.body.some((item) => item._id === itemId));

  const storedItem = await ClothingItem.findById(itemId);
  assert.equal(storedItem.name, 'Rain Jacket');
});

test('items: weather, URL and name are validated', async () => {
  const data = {
    name: 'Jacket',
    weather: 'rainy',
    imageUrl: 'https://example.com/jacket.png',
  };
  const invalidWeather = await request('POST', '/items', data);
  assert.equal(invalidWeather.status, 400);
  const invalidUrl = await request('POST', '/items', {
    ...data,
    weather: 'cold',
    imageUrl: 'bad-url',
  });
  assert.equal(invalidUrl.status, 400);
  const invalidName = await request('POST', '/items', {
    ...data,
    weather: 'hot',
    name: 'X',
  });
  assert.equal(invalidName.status, 400);
});

test('likes: repeated PUT is idempotent and DELETE removes the like', async () => {
  const path = `/items/${itemId}/likes`;
  const liked = await request('PUT', path);
  assert.equal(liked.status, 200);
  assert.deepEqual(liked.body.likes, ['5d8b8592978f8bd833ca8133']);

  const likedAgain = await request('PUT', path);
  assert.equal(likedAgain.status, 200);
  assert.deepEqual(likedAgain.body.likes, liked.body.likes);

  const unliked = await request('DELETE', path);
  assert.equal(unliked.status, 200);
  assert.deepEqual(unliked.body.likes, []);

  const unlikedAgain = await request('DELETE', path);
  assert.equal(unlikedAgain.status, 200);
  assert.deepEqual(unlikedAgain.body.likes, []);
});

test('items: delete and verify the document is no longer present', async () => {
  const deleted = await request('DELETE', `/items/${itemId}`);
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body._id, itemId);
  assert.equal(await ClothingItem.findById(itemId), null);

  const secondDelete = await request('DELETE', `/items/${itemId}`);
  assert.equal(secondDelete.status, 404);
});

test('items: malformed and nonexistent ids produce appropriate status codes', async () => {
  const absentId = String(new mongoose.Types.ObjectId());
  const missingDelete = await request('DELETE', `/items/${absentId}`);
  assert.equal(missingDelete.status, 404);
  const missingLike = await request('PUT', `/items/${absentId}/likes`);
  assert.equal(missingLike.status, 404);
  const missingDislike = await request('DELETE', `/items/${absentId}/likes`);
  assert.equal(missingDislike.status, 404);
  const badDelete = await request('DELETE', '/items/bad-id');
  assert.equal(badDelete.status, 400);
  const badLike = await request('PUT', '/items/bad-id/likes');
  assert.equal(badLike.status, 400);
  const badDislike = await request('DELETE', '/items/bad-id/likes');
  assert.equal(badDislike.status, 400);
});

test('unrecognized endpoint and malformed JSON return JSON errors', async () => {
  const result = await request('GET', '/not-a-route');
  assert.equal(result.status, 404);
  assert.deepEqual(result.body, { message: 'Requested resource not found' });

  const malformed = await global.fetch(`${baseUrl}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.equal(typeof (await malformed.json()).message, 'string');
});

test('unexpected database errors produce a generic 500 response', async (t) => {
  t.mock.method(User, 'find', () =>
    Promise.reject(new Error('Unexpected database failure'))
  );
  const result = await request('GET', '/users');
  assert.equal(result.status, 500);
  assert.deepEqual(result.body, {
    message: 'An error has occurred on the server.',
  });
});
