const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const routes = require('./routes');
const { BAD_REQUEST, SERVER_ERROR } = require('./utils/errors');

const { PORT = 3001 } = process.env;
const app = express();

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  req.user = {
    _id: '5d8b8592978f8bd833ca8133',
  };
  next();
});

app.use('/', routes);

// Malformed JSON and unexpected middleware errors must also receive JSON responses.
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(BAD_REQUEST).send({ message: 'Invalid JSON request body' });
  }
  return res.status(SERVER_ERROR).send({ message: 'An error has occurred on the server.' });
});

if (require.main === module) {
  mongoose.connect('mongodb://127.0.0.1:27017/wtwr_db')
    .then(() => {
      app.listen(PORT, () => {
        console.info(`WTWR API listening on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Could not connect to MongoDB:', err);
      process.exitCode = 1;
    });
}

module.exports = app;
