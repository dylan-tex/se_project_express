const mongoose = require('mongoose');
const validator = require('validator');
const bcrypt = require('bcrypt');
const { UNAUTHORIZED } = require('../utils/errors');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    minlength: 2,
    maxlength: 30,
  },
  avatar: {
    type: String,
    required: true,
    validate: {
      validator(value) {
        return validator.isURL(value);
      },
      message: 'You must enter a valid URL',
    },
  },
  email: {
    type: String,
    required: true,
    unique: true,
    validate: {
      validator(value) {
        return validator.isEmail(value);
      },
      message: 'You must enter a valid email address',
    },
  },
  password: {
    type: String,
    required: true,
    select: false,
  },
});

// The same error is used for an unknown email and an incorrect password.
const invalidCredentials = () =>
  Object.assign(new Error('Incorrect email or password'), {
    statusCode: UNAUTHORIZED,
  });

userSchema.statics.findUserByCredentials = function findUserByCredentials(
  email,
  password
) {
  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email ||
    !password
  ) {
    return Promise.reject(invalidCredentials());
  }

  return this.findOne({ email })
    .select('+password')
    .then((user) => {
      if (!user || !user.password) {
        throw invalidCredentials();
      }
      return bcrypt.compare(password, user.password).then((matched) => {
        if (!matched) {
          throw invalidCredentials();
        }
        return user;
      });
    });
};

module.exports = mongoose.model('user', userSchema);
