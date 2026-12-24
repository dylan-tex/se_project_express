# WTWR (What to Wear?) — Back End

An Express REST API for the WTWR weather-based clothing application. Sprint 13 adds registered accounts, password hashing, JWT authentication, profile editing, and owner-only item deletion to the Sprint 12 MongoDB back end.

## Technologies

- Node.js, Express 4, MongoDB and Mongoose 8
- bcrypt for password hashing; JSON Web Token (JWT) for authorization
- Validator for URL and email validation; CORS for frontend requests
- ESLint with Airbnb Base, Prettier for formatting, Nodemon and Node's built-in test runner

## Getting started

1. Install Node.js and MongoDB Community, and start the local MongoDB service.
2. Run `npm install` to install dependencies. Once the lockfile is current, use `npm ci` for a fresh clone.
3. Start the server with `npm run dev` (development) or `npm start`.
4. Create an account using `POST /signup`, then sign in with `POST /signin`. Include the returned token on protected requests as `Authorization: Bearer YOUR_TOKEN`.

The server runs on `http://localhost:3001` by default and uses `mongodb://127.0.0.1:27017/wtwr_db`. You can override these settings using the `PORT` and `MONGO_URI` environment variables. If a previous sprint has existing users without email/password, start Sprint 13 with a separate database rather than deleting that older data:

```sh
MONGO_URI=mongodb://127.0.0.1:27017/wtwr_sprint13 npm run dev
```

Set `JWT_SECRET` to a private, strong random secret in production. The development fallback is strictly for local development and course tests; never use it in production. A production deployment must also use HTTPS.

### Optional local MongoDB runtime on macOS

On the original development Mac, MongoDB 7.0.50 is available in the ignored `.local-mongodb/` folder. If a MongoDB server is not already running, start a local instance on the standard port from the project directory:

```sh
mkdir -p .local-mongodb/data
.local-mongodb/bin/mongod --dbpath .local-mongodb/data --bind_ip 127.0.0.1 --port 27017 --logpath .local-mongodb/mongod.log --fork
```

The binary, logs, and database files are not included in a fresh clone and must never be committed. For a fresh installation, follow MongoDB's [macOS installation instructions](https://www.mongodb.com/docs/v7.0/tutorial/install-mongodb-on-os-x-tarball/).

## API endpoints

| Method | Path                 | Authentication | Description                                              |
| ------ | -------------------- | -------------- | -------------------------------------------------------- |
| POST   | /signup              | Public         | Register with name, avatar, email, and password          |
| POST   | /signin              | Public         | Sign in with email and password; receive a seven-day JWT |
| GET    | /items               | Public         | List clothing items                                      |
| GET    | /users/me            | Bearer token   | Get the current user                                     |
| PATCH  | /users/me            | Bearer token   | Update name and/or avatar                                |
| POST   | /items               | Bearer token   | Create an item with name, weather, imageUrl              |
| DELETE | /items/:itemId       | Bearer token   | Delete an item owned by the current user                 |
| PUT    | /items/:itemId/likes | Bearer token   | Like an item                                             |
| DELETE | /items/:itemId/likes | Bearer token   | Unlike an item                                           |

### Example signup and signin

```sh
curl -X POST http://localhost:3001/signup \
  -H 'Content-Type: application/json' \
  -d '{"name":"Example User","avatar":"https://example.com/avatar.png","email":"example@example.com","password":"demo-password"}'

curl -X POST http://localhost:3001/signin \
  -H 'Content-Type: application/json' \
  -d '{"email":"example@example.com","password":"demo-password"}'
```

The password is hashed using bcrypt with ten salt rounds and is never returned in API responses. Duplicate emails return 409. Invalid credentials and invalid or absent authorization return 401. The API determines item ownership from the verified token, not client-supplied IDs. Repeated likes are idempotent, and users cannot delete other users' items (403). Invalid input returns 400, missing documents return 404, and unexpected failures return 500.

## Tests

- `npm run lint` checks the source using ESLint, and `npx prettier --check .` checks formatting.
- `npm test` validates the Mongoose schemas without a database.
- `npm run test:integration` uses a running MongoDB instance, creates a uniquely named test database, starts an HTTP server, and tests authentication, profile editing, ownership, validation, likes, CORS, and error responses. Only that test database is removed afterward. Use `TEST_MONGO_URI` to point the tests at an alternative MongoDB server.
- [Official Sprint 13 Postman test collection](https://www.postman.com/tripleten-tests-team/tripleten-se-projects-tests/collection/u1p6ghb/sprint-13-tests?action=share&creator=23570023)
- The provided GitHub Actions workflow is preserved, and `sprint.txt` is set to `13`. Run the official checks after publishing the repository.

## Screenshots

Sign up: the password is hashed and never returned.

![POST /signup returns the new user without a password](screenshots/signup.png)

Sign in: a JWT that lasts seven days.

![POST /signin returns a token](screenshots/signin.png)

Protected routes need a token.

![GET /users/me without a token returns 401](screenshots/no-token.png)

![GET /users/me with a token returns the current user](screenshots/me.png)

Only the owner can delete an item.

![Another user deleting the item gets 403 Forbidden](screenshots/forbidden.png)
