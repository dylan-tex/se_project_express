const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const validator = require('validator');
const User = require('../models/user');
const { MONGO_URI } = require('../utils/config');

async function seed() {
  const { DEMO_EMAIL, DEMO_PASSWORD } = process.env;
  if (
    !DEMO_EMAIL ||
    !validator.isEmail(DEMO_EMAIL) ||
    !DEMO_PASSWORD ||
    !DEMO_PASSWORD.trim() ||
    Buffer.byteLength(DEMO_PASSWORD, 'utf8') > 72
  ) {
    console.error(
      'Provide a valid DEMO_EMAIL and DEMO_PASSWORD to create a development account.'
    );
    process.exitCode = 1;
    return;
  }
  try {
    await mongoose.connect(MONGO_URI);
    await User.init();
    const password = await bcrypt.hash(DEMO_PASSWORD, 10);
    const user = await User.findOneAndUpdate(
      { email: DEMO_EMAIL },
      {
        $setOnInsert: {
          email: DEMO_EMAIL,
          name: 'Test User',
          avatar: 'https://example.com/avatar.png',
          password,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    console.info('Development user ready:', user._id.toString());
  } catch (err) {
    console.error('Could not create development account:', err.name);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
