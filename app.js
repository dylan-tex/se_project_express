const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const routes = require('./routes');
const User = require('./models/user');
const { MONGO_URI } = require('./utils/config');
const { BAD_REQUEST, SERVER_ERROR } = require('./utils/errors');

const { PORT = 3001 } = process.env;
const app = express();

app.use(cors());
app.use(express.json());

app.use('/', routes);

// Malformed JSON and unexpected middleware errors must also receive JSON responses.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  if (err.type === 'entity.parse.failed') {
    return res
      .status(BAD_REQUEST)
      .send({ message: 'Invalid JSON request body' });
  }
  console.error('Request failed:', err.name);
  return res
    .status(SERVER_ERROR)
    .send({ message: 'An error has occurred on the server.' });
});

if (require.main === module) {
  mongoose
    .connect(MONGO_URI)
    .then(() => User.init())
    .then(() => {
      app.listen(PORT, () => {
        console.info(`WTWR API listening on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Could not initialize MongoDB:', err.message);
      mongoose.disconnect().catch(() => {});
      process.exitCode = 1;
    });
}

module.exports = app;
