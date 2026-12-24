const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../utils/config');
const { UNAUTHORIZED } = require('../utils/errors');

const auth = (req, res, next) => {
  const { authorization } = req.headers;
  const unauthorized = () =>
    res.status(UNAUTHORIZED).send({ message: 'Authorization required' });

  if (
    typeof authorization !== 'string' ||
    !/^Bearer \S+$/i.test(authorization)
  ) {
    return unauthorized();
  }

  const token = authorization.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    if (
      typeof payload._id !== 'string' ||
      !/^[a-f0-9]{24}$/i.test(payload._id)
    ) {
      return unauthorized();
    }
    req.user = payload;
  } catch (err) {
    return unauthorized();
  }
  return next();
};

module.exports = auth;
