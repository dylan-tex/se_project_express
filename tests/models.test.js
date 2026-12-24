const assert = require('node:assert/strict');
const { test } = require('node:test');
const mongoose = require('mongoose');
const User = require('../models/user');
const ClothingItem = require('../models/clothingItem');

const owner = new mongoose.Types.ObjectId();

const makeUser = (overrides = {}) =>
  new User({
    name: 'Test User',
    avatar: 'https://example.com/avatar.png',
    email: 'test@example.com',
    password: 'hashed-password',
    ...overrides,
  });

const makeItem = (overrides = {}) =>
  new ClothingItem({
    name: 'Rain Jacket',
    weather: 'warm',
    imageUrl: 'https://example.com/jacket.png',
    owner,
    ...overrides,
  });

test('a valid user contains name, avatar, email and password', () => {
  assert.equal(makeUser().validateSync(), undefined);
});

test('user name must be between 2 and 30 characters', () => {
  assert.ok(makeUser({ name: 'A' }).validateSync().errors.name);
  assert.ok(makeUser({ name: 'a'.repeat(31) }).validateSync().errors.name);
  assert.ok(makeUser({ name: '' }).validateSync().errors.name);
});

test('user avatar is a required URL', () => {
  assert.ok(makeUser({ avatar: '' }).validateSync().errors.avatar);
  assert.ok(makeUser({ avatar: 'not-a-url' }).validateSync().errors.avatar);
});

test('valid clothing item defaults to no likes and a creation date', () => {
  const item = makeItem();
  assert.equal(item.validateSync(), undefined);
  assert.deepEqual([...item.likes], []);
  assert.ok(item.createdAt instanceof Date);
  assert.equal(item.owner.toString(), owner.toString());
});

test('clothing item fields are validated', () => {
  assert.ok(makeItem({ name: 'X' }).validateSync().errors.name);
  assert.ok(makeItem({ name: 'a'.repeat(31) }).validateSync().errors.name);
  assert.ok(makeItem({ weather: 'rainy' }).validateSync().errors.weather);
  assert.ok(makeItem({ imageUrl: 'not-a-url' }).validateSync().errors.imageUrl);
  assert.ok(makeItem({ owner: undefined }).validateSync().errors.owner);
});

test('all three frontend weather types are valid', () => {
  ['hot', 'warm', 'cold'].forEach((weather) => {
    assert.equal(makeItem({ weather }).validateSync(), undefined);
  });
});

test('email must be unique, valid and present', () => {
  assert.ok(makeUser({ email: 'not-an-email' }).validateSync().errors.email);
  assert.ok(makeUser({ email: undefined }).validateSync().errors.email);
  assert.equal(User.schema.path('email').options.unique, true);
});

test('password is required and not selected by default', () => {
  assert.ok(makeUser({ password: undefined }).validateSync().errors.password);
  assert.equal(User.schema.path('password').options.select, false);
});
