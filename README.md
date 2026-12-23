
<p align="center">
  <img src="./assets/beneath-us-header.gif" width="100%" alt="BENEATH US">
</p>

<img src="./assets/headers/overview.svg" width="100%" alt="Overview">

BENEATH US is a two-player online cooperative horror escape room game where players must work together to solve puzzles, survive challenges, and escape an underground facility.

This repository contains the Node.js, Express, and MongoDB backend for BENEATH US.

The backend handles user authentication, team management, real-time multiplayer communication, puzzle validation, shared game timers, level progression, and persistent game progress using Socket.IO.

<img src="./assets/headers/related-links.svg" width="100%" alt="Related Links">

- **Backend API:** Coming soon
- **Frontend Application:** Coming soon
- **Backend Repository:** https://github.com/ruqayaahabib/BENEATH-US-BACKEND
- **Frontend Repository:** https://github.com/ruqayaahabib/BENEATH-US-FRONTEND

<img src="./assets/headers/technologies.svg" width="100%" alt="Technologies Used">

- Node.js
- Express 5
- MongoDB
- Mongoose
- JSON Web Tokens (JWT)
- bcrypt
- Socket.IO
- dotenv
- Morgan
- CORS
- express-rate-limit
- Jest
- Supertest

<img src="./assets/headers/features.svg" width="100%" alt="Features">

- User registration and login with hashed passwords and JWT authentication.
- Authentication middleware for protected API routes.
- Authenticated Socket.IO connections.
- Team creation, retrieval, updating, and deletion.
- Team joining and leaving with a maximum capacity of two players.
- Ownership-based authorization for team management.
- Request and database schema validation.
- MongoDB relationships between database models.
- Real-time team chat with temporary chat history.
- Automatic player role assignment.
- Player readiness and multiplayer session management.
- Real-time player movement synchronization.
- Server-side puzzle validation.
- Shared game timers and retry mechanisms.
- Multiplayer pause and resume synchronization.
- Level progression and scene synchronization.
- Persistent multiplayer game progress.
- Room completion and escape statistics.
- Error handling with appropriate HTTP status codes.

<img src="./assets/headers/project-structure.svg" width="100%" alt="Project Structure">

```
BENEATH-US-BACKEND/
├── assets/
│   ├── headers/
│   └── beneath-us-header.gif
├── config/
│   └── db.js
├── middleware/
│   ├── rateLimiters.js
│   ├── validateObjectId.js
│   ├── verifyToken.js
│   └── verify-socket-token.js
├── models/
│   ├── User.js
│   ├── Team.js
│   ├── Room.js
│   ├── Hallway.js
│   ├── Puzzle.js
│   ├── Item.js
│   ├── Inventory.js
│   ├── GameSession.js
│   └── MultiplayerProgress.js
├── routes/
│   ├── auth.routes.js
│   └── team.routes.js
├── services/
│   ├── blood-game.service.js
│   ├── chat-history.service.js
│   └── game-session.service.js
├── sockets/
│   ├── chat.socket.js
│   └── game.socket.js
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
└── server.js
```

<img src="./assets/headers/folder-responsibilities.svg" width="100%" alt="Folder Responsibilities">

| Folder / File | Purpose |
| --- | --- |
| `assets/` | README banner and section headers |
| `config/` | MongoDB connection configuration |
| `middleware/` | Authentication, validation, and rate limiting middleware |
| `models/` | Mongoose schemas and database models |
| `routes/` | Express REST API routes and request handling |
| `services/` | Game logic, player role assignment, and temporary chat history |
| `sockets/` | Real-time multiplayer communication, chat, and game events |
| `server.js` | Express and Socket.IO configuration, CORS, routes, database connection, and server startup |

<img src="./assets/headers/getting-started.svg" width="100%" alt="Getting Started">

### Prerequisites

Install:

- Node.js
- npm
- MongoDB locally or a MongoDB Atlas account

<img src="./assets/headers/installation.svg" width="100%" alt="Installation">

### 1. Clone the repository

```bash
git clone https://github.com/ruqayaahabib/BENEATH-US-BACKEND.git
cd BENEATH-US-BACKEND
```

### 2. Install dependencies

```bash
npm install
```

### 3. Create the environment file

Create a `.env` file in the root directory:

```env
PORT=3000
MONGODB_URI=your-connection-string
CLIENT_URL=http://localhost:5173
JWT_SECRET=your-secure-secret-key
```

### 4. Start the development server

If Nodemon is installed:

```bash
npm run dev
```

Alternatively:

```bash
npm start
```

The API should be available at:

```
http://localhost:3000
```

<img src="./assets/headers/database-models.svg" width="100%" alt="Database Models">

### User

| Field | Type | Rules |
| --- | --- | --- |
| username | String | Required, unique, trimmed, lowercase |
| hashedPassword | String | Required, hashed with bcrypt, excluded from JSON responses |
| createdAt | Date | Generated automatically |
| updatedAt | Date | Generated automatically |

### Team

| Field | Type | Rules |
| --- | --- | --- |
| name | String | Required, unique, trimmed |
| description | String | Optional |
| max_members | Number | Required, default 2, only accepts 2 |
| members | ObjectId[] | References User |
| createdBy | ObjectId | Required, references User |

### Room

| Field | Type | Rules |
| --- | --- | --- |
| title | String | Required, trimmed |
| description | String | Optional |
| levelNumber | Number | Required |
| nextHallway | ObjectId | References Hallway |

### Hallway

| Field | Type | Rules |
| --- | --- | --- |
| name | String | Required, trimmed |
| nextRoom | ObjectId | Required, references Room |

### Puzzle

| Field | Type | Rules |
| --- | --- | --- |
| title | String | Required, trimmed |
| description | String | Optional |
| type | String | Required |
| solution | String | Required |
| roomId | ObjectId | Required, unique, references Room |

### Item

| Field | Type | Rules |
| --- | --- | --- |
| name | String | Required, trimmed |
| description | String | Optional |
| roomId | ObjectId | Required, references Room |
| image | String | Optional |
| isCollectible | Boolean | Default false |

### Inventory

| Field | Type | Rules |
| --- | --- | --- |
| gameSessionId | ObjectId | Required, references GameSession |
| userId | ObjectId | Required, references User |
| itemId | ObjectId | Required, references Item |
| collectedAt | Date | Default current date |

### GameSession

| Field | Type | Rules |
| --- | --- | --- |
| teamId | ObjectId | Required, references Team |
| currentRoom | ObjectId | Required, references Room |
| solvedPuzzles | ObjectId[] | References Puzzle |
| status | String | playing, completed, or failed; default playing |
| startedAt | Date | Default current date |
| endedAt | Date | Optional |

### MultiplayerProgress

| Field | Type | Rules |
| --- | --- | --- |
| teamId | ObjectId | Required, unique |
| scene | String | Default GameScene |
| positions | Mixed | Default empty object |
| opening | Mixed | Default null |
| graveyard | Boolean | Default false |
| reaction | Number | Default 0 |
| laboratory | Boolean | Default false |
| blood | Mixed | Default null |
| maze | Mixed | Default null |
| timer | Mixed | Default null |
| exited | Boolean | Default false |
| started | Boolean | Default false |
| escapes | Number | Default 0 |
| createdAt | Date | Generated automatically |
| updatedAt | Date | Generated automatically |

The User, Team, and MultiplayerProgress models are actively used by the current backend. The remaining models define the wider game data structure.

<img src="./assets/headers/entity-relationships.svg" width="100%" alt="Entity Relationships">

<!-- Add the ERD image here -->

- A User can belong to one Team through the team management API.
- A Team can contain a maximum of two Users.
- A Team is created by one User.
- A Team is associated with one MultiplayerProgress record through its teamId.
- A Room can connect to a Hallway.
- A Hallway leads to a Room.
- A Room can have one Puzzle and multiple Items.
- A Team can have multiple GameSession records.
- A GameSession references its current Room and solved Puzzles.
- An Inventory record connects a User, an Item, and a GameSession.

<img src="./assets/headers/api-base-url.svg" width="100%" alt="API Base URL">

### Local Development

```
http://localhost:3000
```

### Production

Coming soon.

<img src="./assets/headers/endpoints.svg" width="100%" alt="Endpoints">

Protected routes require the following authorization header:

```
Authorization: Bearer <token>
```

### Authentication

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/auth/sign-up` | Public | Register a new user |
| POST | `/auth/sign-in` | Public | Log in and receive a JWT |

### Teams

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/teams` | Authenticated | Retrieve all teams |
| GET | `/teams/my-team` | Authenticated | Retrieve the current user's team |
| GET | `/teams/:teamId` | Authenticated | Retrieve a specific team |
| POST | `/teams` | Authenticated | Create a new team |
| PUT | `/teams/:teamId` | Team Creator | Update team details |
| DELETE | `/teams/:teamId` | Team Creator | Delete a team |
| POST | `/teams/:teamId/join` | Authenticated | Join an available team |
| POST | `/teams/:teamId/leave` | Non-creator Team Member | Leave the current team |

### Multiplayer Progress

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/teams/my-team/progress` | Team Member | Retrieve game progress, room completion, and escape statistics |

### Socket.IO Events

Clients connect using JWT authentication:

```javascript
auth: { token }
```

Authenticated players are assigned to their team's Socket.IO room for real-time communication and gameplay synchronization.

#### Game Session

| Event | Description |
| --- | --- |
| `game:get-role` | Retrieve the assigned player role |
| `game:role-assigned` | Receive the assigned player role |
| `game:get-state` | Retrieve the current game state |
| `game:ready` | Handle player readiness |
| `game:enter` | Enter the game session |
| `game:pause` | Synchronize pause and resume state |
| `game:exit` | Exit the game session |
| `player:move` | Send player movement |
| `player:moved` | Receive another player's movement |
| `opening:done` | Synchronize opening sequence completion |

#### Team Chat

| Event | Description |
| --- | --- |
| `send-message` | Send a team chat message |
| `receive-message` | Receive a team chat message |
| `get-chat-history` | Retrieve temporary team chat history |
| `chat-ready` | Notify the client that the chat room is ready |
| `chat-unavailable` | Notify the client that team chat is unavailable |
| `chat-cleared` | Notify players that chat history has been cleared |

#### Level 1 — Graveyard

| Event | Description |
| --- | --- |
| `graveyard:get-state` | Retrieve the graveyard puzzle state |
| `graveyard:submit` | Validate the graveyard puzzle solution |
| `graveyard:solved` | Notify players that the puzzle has been solved |

#### Level 2 — Laboratory

| Event | Description |
| --- | --- |
| `lab:reaction` | Process laboratory puzzle interactions |
| `lab:password` | Validate the laboratory password |

#### Level 3 — Blood Trial

| Event | Description |
| --- | --- |
| `blood:get` | Retrieve Blood Trial state |
| `blood:ready` | Mark a player as ready |
| `blood:decision` | Submit a player decision |
| `blood:next` | Continue to the next round |
| `blood:exit` | Handle Blood Trial exit |

#### Final Level — Maze

| Event | Description |
| --- | --- |
| `maze:pickup` | Handle key collection |
| `maze:insert` | Handle key insertion |
| `maze:open-elevator` | Handle elevator activation |
| `maze:escape` | Register a successful escape |
| `maze:caught` | Handle a caught player |
| `maze:radio` | Synchronize radio interactions |
| `maze:retry` | Restart the maze challenge |
| `maze:creature` | Synchronize creature-related events |

#### Game Timer

| Event | Description |
| --- | --- |
| `timer:hint-seen` | Track inspected hints |
| `timer:intro-done` | Synchronize timer introduction completion |
| `timer:retry` | Retry a timed challenge |

<img src="./assets/headers/status-codes.svg" width="100%" alt="Status Codes">

| Status | Meaning in this API |
| --- | --- |
| 200 | Successful request |
| 201 | Resource created successfully |
| 400 | Invalid request or validation failure |
| 401 | Invalid credentials or authentication token |
| 403 | Authenticated but not permitted |
| 404 | Resource not found |
| 409 | Resource conflict, such as a duplicate username or team name |
| 500 | Unexpected server error |

<img src="./assets/headers/testing.svg" width="100%" alt="Testing">

Jest and Supertest are installed, but there are no automated tests yet.

```bash
npm test
```

Tests should use a dedicated test database or an in-memory database.

<img src="./assets/headers/future-enhancements.svg" width="100%" alt="Future Enhancements">

- Implement automated API tests using Jest and Supertest.
- Add multiplayer integration tests.
- Apply rate limiting to authentication and API endpoints.
- Improve request validation and centralized error handling.
- Add persistent team chat history.
- Expand player statistics and game analytics.
- Improve scalability for concurrent multiplayer sessions.

<img src="./assets/headers/team-members.svg" width="100%" alt="Team Members">

| Name | GitHub | Responsibilities |
| --- | --- | --- |
| Zainab | [zainabali98](https://github.com/zainabali98) | Team Leader, Frontend, Backend, Level 1 (Graveyard), Level 3 (Blood Trial) |
| Ruqaya | [ruqayaahabib](https://github.com/ruqayaahabib) | Frontend, Backend, Level 2 (Laboratory), UI Design |
| Nouf | [Noufmuhammed](https://github.com/Noufmuhammed) | Frontend, Backend, Final Level (Maze) |

<img src="./assets/headers/credits.svg" width="100%" alt="Credits">

Developed as part of the General Assembly Software Engineering Bootcamp Capstone Project.

- [Tiled Map Editor](https://www.mapeditor.org/) — Level and tilemap design.
- [Phaser 3](https://phaser.io/) — 2D game development.
- [Socket.IO](https://socket.io/) — Real-time multiplayer communication and synchronization.
- [General Assembly](https://generalassemb.ly/) — Educational guidance and resources.
