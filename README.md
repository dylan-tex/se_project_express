# WTWR (What to Wear?) — Back End

A REST API for the WTWR weather-based clothing application. This is the Sprint 12 backend: it stores users, clothing items, and likes in MongoDB and provides JSON endpoints for the React frontend.

## Video walkthrough

[Watch the walkthrough on Loom](https://www.loom.com/share/cbe183c958d14bb7a470867a6b3e6801): a short narrated demo of every endpoint, including the 400 and 404 error cases.

## Technologies

- Node.js and Express 4
- MongoDB and Mongoose 8
- Validator for URL validation
- ESLint with Airbnb Base, Prettier for formatting, and Nodemon for development

## Setup

1. Install Node.js and MongoDB Community 7.0. Start the local MongoDB service.
2. Install the dependencies with `npm install`.
3. Run `npm run seed` once to create the temporary development user.
4. Run `npm run dev` for hot reload or `npm run start` for the regular server.

### Optional local MongoDB runtime on macOS

If Homebrew is blocked by outdated Command Line Tools, MongoDB's official macOS tarball can be used instead. On this development computer, the verified MongoDB 7.0.50 binary is extracted in the ignored `.local-mongodb/` directory. Start it from the repository root with:

```bash
mkdir -p .local-mongodb/data
.local-mongodb/bin/mongod --dbpath .local-mongodb/data --bind_ip 127.0.0.1 --port 27017 --logpath .local-mongodb/mongod.log --fork
```

The local database is only accessible from this computer. The binary, logs, and database files must never be committed. This optional directory is not included in a fresh clone; use a regular MongoDB installation instead, or follow the official [macOS tarball instructions](https://www.mongodb.com/docs/v7.0/tutorial/install-mongodb-on-os-x-tarball/).

The API listens on `http://localhost:3001` by default and connects to `mongodb://127.0.0.1:27017/wtwr_db`. Set the `PORT` environment variable if port 3001 is occupied. Stop the Sprint 11 mock JSON server first if it is still using that port.

## Endpoints

| Method | Path                 | Description            |
| ------ | -------------------- | ---------------------- |
| GET    | /users               | List users             |
| GET    | /users/:userId       | Get a user by ID       |
| POST   | /users               | Create a user          |
| GET    | /items               | List clothing items    |
| POST   | /items               | Create a clothing item |
| DELETE | /items/:itemId       | Delete a clothing item |
| PUT    | /items/:itemId/likes | Like an item           |
| DELETE | /items/:itemId/likes | Unlike an item         |

Create users with a JSON body containing `name` and `avatar`. Create clothing items with `name`, `weather` (hot, warm, or cold), and `imageUrl`. The server sets the owner's ID, creation time, and initial empty likes array. Repeated likes never create duplicate entries.

The temporary user middleware associates requests with a single development user. This is only the Sprint 12 placeholder for authentication; do not deploy it as a production authentication system. The next sprint will replace it.

Validation and malformed ID errors return status 400; missing documents and unknown endpoints return 404; unexpected server errors return 500.

## Screenshots

Requests sent to the running API and the JSON it returns.

**Creating a user:** the schema validates the name and avatar URL.

![POST /users creates a user](screenshots/create-user.png)

**Creating a clothing item:** the server sets the owner from `req.user`, an empty likes list and the creation date.

![POST /items creates a clothing item](screenshots/create-item.png)

**Liking an item twice:** `$addToSet` keeps the user in the likes list only once.

![PUT /items/:itemId/likes does not add duplicates](screenshots/likes.png)

**Error handling:** a malformed ID returns 400 with a JSON message instead of crashing.

![GET /users/not-a-real-id returns 400](screenshots/invalid-id.png)

## Checks

- `npm run lint` checks code style, and `npx prettier --check .` checks formatting.
- `npm test` runs schema validation tests without connecting to a database.
- `npm run test:integration` starts an isolated temporary test database and HTTP server, checks every API route, validation, missing/invalid IDs, duplicate likes, and JSON errors, then removes only the test database.
- TripleTen's official GitHub Actions configuration is preserved. The project also uses the official Sprint 12 Postman test collection.

Keep `sprint.txt` set to `12` for this project.
