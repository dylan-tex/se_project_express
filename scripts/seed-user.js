const mongoose = require('mongoose');
const User = require('../models/user');

async function seed() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/wtwr_db');
    const user = await User.findByIdAndUpdate(
      '5d8b8592978f8bd833ca8133',
      {
        $setOnInsert: {
          name: 'Test User',
          avatar: 'https://example.com/avatar.png',
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    console.info('Development user ready:', user._id.toString());
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
