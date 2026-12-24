const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const validator = require('validator');
const User = require('../models/user');
const { JWT_SECRET } = require('../utils/config');
const {
  BAD_REQUEST,
  UNAUTHORIZED,
  NOT_FOUND,
  CONFLICT,
  SERVER_ERROR,
} = require('../utils/errors');

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  avatar: user.avatar,
  email: user.email,
});

const handleUserError = (err, res) => {
  if (err.code === 11000) {
    return res
      .status(CONFLICT)
      .send({ message: 'A user with this email already exists' });
  }
  if (err.statusCode === UNAUTHORIZED) {
    return res
      .status(UNAUTHORIZED)
      .send({ message: 'Incorrect email or password' });
  }
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(BAD_REQUEST).send({ message: 'Invalid user data' });
  }
  if (err.name === 'DocumentNotFoundError') {
    return res.status(NOT_FOUND).send({ message: 'User not found' });
  }
  // Avoid logging credentials or complete incoming request bodies.
  console.error('User operation failed:', err.name);
  return res
    .status(SERVER_ERROR)
    .send({ message: 'An error has occurred on the server.' });
};

const createUser = (req, res) => {
  const { name, avatar, email, password } = req.body || {};

  if (
    typeof name !== 'string' ||
    typeof avatar !== 'string' ||
    typeof email !== 'string' ||
    !validator.isEmail(email) ||
    typeof password !== 'string' ||
    !password.trim() ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    return res.status(BAD_REQUEST).send({ message: 'Invalid user data' });
  }

  return bcrypt
    .hash(password, 10)
    .then((hash) =>
      User.create({
        name,
        avatar,
        email,
        password: hash,
      })
    )
    .then((user) => res.status(201).send(publicUser(user)))
    .catch((err) => handleUserError(err, res));
};

const login = (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    !email.trim() ||
    typeof password !== 'string' ||
    !password.trim()
  ) {
    return res
      .status(BAD_REQUEST)
      .send({ message: 'Email and password are required' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res
      .status(UNAUTHORIZED)
      .send({ message: 'Incorrect email or password' });
  }

  return User.findUserByCredentials(email, password)
    .then((user) => {
      const token = jwt.sign({ _id: user._id }, JWT_SECRET, {
        expiresIn: '7d',
      });
      return res.send({ token });
    })
    .catch((err) => handleUserError(err, res));
};

const getCurrentUser = (req, res) =>
  User.findById(req.user._id)
    .orFail()
    .then((user) => res.send(publicUser(user)))
    .catch((err) => handleUserError(err, res));

const updateCurrentUser = (req, res) => {
  const { name, avatar } = req.body || {};
  const updates = {};

  if (name !== undefined) updates.name = name;
  if (avatar !== undefined) updates.avatar = avatar;

  if (
    Object.keys(updates).length === 0 ||
    Object.values(updates).some((value) => typeof value !== 'string')
  ) {
    return res
      .status(BAD_REQUEST)
      .send({ message: 'A valid name or avatar is required' });
  }

  return User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  })
    .orFail()
    .then((user) => res.send(publicUser(user)))
    .catch((err) => handleUserError(err, res));
};

module.exports = {
  createUser,
  login,
  getCurrentUser,
  updateCurrentUser,
};
