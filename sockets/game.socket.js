const { getPlayerRole } = require('../services/game-session.service');
const Progress = require('../models/MultiplayerProgress');
const blood = require('../services/blood-game.service');
const chatHistory = require('../services/chat-history.service');

const sessions = new Map();

function clearChat(io, teamId) {
    chatHistory.delete(teamId);
    io.to(teamId).emit('chat-cleared');
}

const sequence = [
    'cross', 'skull', 'circleCross',
    'triangle', 'crescent', 'diamond'
];

const values = [0, 3, 6, 9, 4, 8, 11];
const targets = [8, 5, 7, 6, 4];

const next = {
    GameScene: 'Hallway01Scene',
    Hallway01Scene: 'LaboratoryScene',
    LaboratoryScene: 'Hallway02Scene',
    Hallway02Scene: 'blood',
    blood: 'Hallway03Scene',
    Hallway03Scene: 'MazeScene'
};

const TIMERS = {
    GameScene: 180000,
    LaboratoryScene: 300000
};

const TIMER_HINTS = {
    GameScene: ['TV', 'Grave1', 'Grave2', 'Grave3', 'Grave4'],
    LaboratoryScene: ['body', 'board', 'table']
};

const TIMER_WAIT = 15000;

const newMaze = (attempt = 0) => ({
    realKeyId: 1 + Math.floor(Math.random() * 2),
    holders: { 1: null, 2: null },
    used: { 1: false, 2: false },
    survivor: null,
    elevatorOpen: false,
    escaped: false,
    caught: null,
    attempt
});

const mazeView = m => m && {
    holders: m.holders,
    used: m.used,
    survivor: m.survivor,
    elevatorOpen: m.elevatorOpen,
    escaped: m.escaped,
    caught: m.caught,
    attempt: m.attempt,
    radio: m.radio || 0
};

// Shared Pause

function isGamePaused(s) {
    return s.paused.player1 && s.paused.player2;
}

function setSharedPause(s, paused) {
    s.paused.player1 = paused;
    s.paused.player2 = paused;
}
function isOpeningActive(s) {
    return s.data.scene === 'GameScene' &&
        s.data.opening &&
        (!s.data.opening.player1 || !s.data.opening.player2);
}
function view(s, role) {
    const { blood: secret, maze, ...publicData } = s.data;

    return {
        ...publicData,
        gameActive: Object.entries(s.entered).some(
            ([r, socketId]) => s.sockets[r] === socketId
        ) && !s.data.exited,
        paused: s.paused,
        bothPaused: isGamePaused(s),
        maze: mazeView(maze),
        serverNow: Date.now(),

        scene: s.data.scene === 'blood'
            ? (role === 'player1'
                ? 'BloodRoomAScene'
                : 'BloodRoomBScene')
            : s.data.scene
    };
}

async function load(id) {
    if (!sessions.has(id)) {

        sessions.set(id, (async () => {

            const doc = await Progress.findOneAndUpdate(
                { teamId: id },
                { $setOnInsert: { teamId: id } },
                {
                    upsert: true,
                    new: true,
                    setDefaultsOnInsert: true
                }
            );

            const sharedPaused = !doc.exited && Boolean(
                (
                    doc.timer?.scene === doc.scene &&
                    doc.timer?.pausedAt
                ) ||
                (
                    doc.scene === 'blood' &&
                    doc.blood?.pausedAt
                )
            );

            return {
                data: {
                    scene: doc.scene,
                    positions: doc.positions || {},
                    opening: doc.opening || null,
                    graveyard: doc.graveyard,
                    reaction: doc.reaction,
                    laboratory: doc.laboratory,
                    blood: doc.blood || null,
                    maze: doc.maze || null,
                    escapes: Math.max(
                        doc.escapes ?? 0,
                        doc.maze?.escaped ? 1 : 0
                    ),
                    timer: doc.timer || null,
                    exited: doc.exited || false,
                    started: Boolean(
                        doc.started ||
                        doc.exited ||
                        doc.scene !== 'GameScene' ||
                        doc.timer ||
                        doc.graveyard ||
                        doc.reaction ||
                        doc.laboratory ||
                        doc.blood ||
                        doc.maze ||
                        Object.keys(doc.positions || {}).length
                    )
                },

                queue: Promise.resolve(),
                dirty: false,
                ready: {},
                sockets: {},
                entered: {},
                paused: {
                    player1: sharedPaused,
                    player2: sharedPaused
                }
            };

        })().catch(e => {
            sessions.delete(id);
            throw e;
        }));
    }

    return sessions.get(id);
}

function save(id, s) {

    const snapshot = JSON.parse(JSON.stringify(s.data));

    s.dirty = false;

    const job = s.queue.catch(() => { }).then(() =>
        Progress.updateOne(
            { teamId: id },
            { $set: snapshot }
        )
    );

    s.queue = job;

    job.catch(e => {
        s.dirty = true;
        console.error(e);
    });

    return job;
}

async function gameSocket(io, socket, team) {

    const role = getPlayerRole(team, socket.user._id);

    if (!role) return;

    const id = socket.teamId;
    const s = await load(id);

    if (!socket.connected) return;

    socket.playerRole = role;
    s.sockets[role] = socket.id;

    delete s.ready[role];

    const active = () => s.sockets[role] === socket.id;

    const broadcast = () => {
        for (const r of ['player1', 'player2']) {
            if (s.sockets[r]) {
                io.to(s.sockets[r]).emit(
                    'game:state',
                    view(s, r)
                );
            }
        }
    };

    const reply = (cb, data) => {
        if (typeof cb === 'function') {
            cb(data);
        }
    };

    const action = (name, fn) => {

        socket.on(name, async (data, cb) => {

            if (!active()) return;

            if (s.data.exited && name !== 'game:exit' && name !== 'game:enter') {
                return reply(cb, {
                    success: false,
                    message: 'GAME EXITED'
                });
            }

            if (name !== 'game:enter' && s.entered[role] !== socket.id) {
                return reply(cb, {
                    success: false,
                    message: 'ENTER GAME FIRST'
                });
            }

            // Block gameplay actions while paused
            if (
                isGamePaused(s) &&
                name !== 'game:pause' &&
                name !== 'game:exit' &&
                name !== 'game:enter'
            ) {
                return reply(cb, {
                    success: false,
                    message: 'GAME PAUSED'
                });
            }

            try {
                await fn(data, cb);
            } catch (e) {
                console.error(e);

                reply(cb, {
                    success: false,
                    message: 'SERVER ERROR'
                });
            }
        });
    };

    socket.on('game:get-role', cb => {
        reply(cb, {
            playerRole: role,
            teamId: id,
            session: view(s, role)
        });
    });

    socket.on('game:get-state', cb => {
        reply(cb, view(s, role));
    });

    // Graveyard

    socket.on('graveyard:get-state', cb => {
        reply(cb, {
            isSolved: s.data.graveyard
        });
    });

    action('graveyard:submit', async (a, cb) => {

        if (
            s.data.scene !== 'GameScene' ||
            !Array.isArray(a) ||
            a.length !== 6 ||
            !sequence.every((v, i) => a[i] === v)
        ) {
            return reply(cb, {
                success: false
            });
        }

        s.data.graveyard = true;

        await save(id, s);

        io.to(id).emit('graveyard:solved');

        broadcast();

        reply(cb, {
            success: true
        });
    });

    // Laboratory

    action('lab:reaction', async (a, cb) => {

        const n = s.data.reaction;

        if (
            s.data.scene !== 'LaboratoryScene' ||
            n >= 5 ||
            a?.index !== n ||
            !Array.isArray(a.ids) ||
            a.ids.length !== 2 ||
            a.ids.some(i =>
                !Number.isInteger(i) || i < 1 || i > 6
            ) ||
            Math.abs(
                values[a.ids[0]] - values[a.ids[1]]
            ) !== targets[n]
        ) {
            return reply(cb, {
                success: false,
                message: 'REACTION FAILED',
                reaction: n
            });
        }

        s.data.reaction++;

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true,
            reaction: s.data.reaction,
            message: 'REACTION SUCCESSFUL'
        });
    });

    action('lab:password', async (a, cb) => {

        if (
            s.data.scene !== 'LaboratoryScene' ||
            s.data.reaction !== 5 ||
            typeof a !== 'string' ||
            a.trim().toUpperCase() !== 'BEAST'
        ) {
            return reply(cb, {
                success: false
            });
        }

        s.data.laboratory = true;

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });
    action('opening:done', async (a, cb) => {

        if (!isOpeningActive(s)) {
            return reply(cb, {
                success: true
            });
        }

        s.data.opening[role] = true;

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });
    // Player movement

    socket.on('player:move', a => {

        if (
            !active() ||
            s.entered[role] !== socket.id ||
            s.data.exited ||
            isGamePaused(s) ||
            isOpeningActive(s) ||
            !a ||
            a.scene !== s.data.scene ||
            !Number.isFinite(a.x) ||
            !Number.isFinite(a.y) ||
            !['up', 'down', 'left', 'right'].includes(a.direction) ||
            typeof a.isMoving !== 'boolean'
        ) return;

        s.data.positions[role] = { ...a };

        s.dirty = true;

        socket.to(id).emit('player:moved', {
            ...a,
            playerRole: role
        });
    });

    // Room transitions

    action('game:ready', async (a, cb) => {

        if (
            !a ||
            a.scene !== s.data.scene ||
            !next[a.scene]
        ) {
            return reply(cb, {
                success: false
            });
        }

        s.ready[role] = a.ready === true;

        if (
            !s.ready.player1 ||
            !s.ready.player2 ||
            !s.sockets.player1 ||
            !s.sockets.player2
        ) {
            return reply(cb, {
                success: true
            });
        }

        if (
            (a.scene === 'GameScene' && !s.data.graveyard) ||
            (a.scene === 'LaboratoryScene' && !s.data.laboratory) ||
            (a.scene === 'blood' && s.data.blood?.status !== 'won')
        ) {
            return reply(cb, {
                success: false
            });
        }

        s.data.scene = next[a.scene];
        s.data.positions = {};
        s.ready = {};

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });

    // Blood rooms

    const bloodView = () => {

        return s.data.scene === 'blood' && s.data.blood
            ? blood.view(s.data.blood, role)
            : null;
    };

    const publishBlood = () => {

        if (
            s.data.scene !== 'blood' ||
            !s.data.blood
        ) return;

        if (s.data.blood.status === 'lost' && chatHistory.has(id)) {
            clearChat(io, id);
        }

        for (const r of ['player1', 'player2']) {

            if (s.sockets[r]) {

                io.to(s.sockets[r]).emit(
                    'blood:state',
                    blood.view(s.data.blood, r)
                );
            }
        }
    };

    socket.on('blood:get', cb => {
        if (active()) {
            reply(cb, bloodView());
        }
    });

    for (const type of ['ready', 'decision', 'next']) {

        action('blood:' + type, async (a, cb) => {

            if (s.data.scene !== 'blood') {
                return reply(cb, {
                    success: false
                });
            }

            if (!s.data.blood) {
                s.data.blood = blood.create();
            }

            const expired = blood.expire(s.data.blood);

            const success = !expired &&
                blood.act(
                    s.data.blood,
                    role,
                    type,
                    a,
                    s.sockets
                );

            if (success || expired) {
                await save(id, s);
            }

            publishBlood();

            reply(cb, {
                success,
                view: bloodView()
            });
        });
    }

    // Room timers

    const roomSolved = sc => {

        if (sc === 'GameScene') {
            return s.data.graveyard;
        }

        if (sc === 'LaboratoryScene') {
            return s.data.laboratory;
        }

        return false;
    };

    // Shared Pause System

    const updateTimerPause = () => {

        const t = s.data.timer;

        if (
            !t ||
            !t.endsAt ||
            t.expired ||
            t.scene !== s.data.scene ||
            roomSolved(t.scene)
        ) return;

        const shouldPause =
            s.data.exited || isGamePaused(s);

        const now = Date.now();

        if (shouldPause && !t.pausedAt) {

            if (now >= t.endsAt) {
                t.expired = true;
                clearChat(io, id);
                return;
            }

            t.pausedAt = now;

        } else if (!shouldPause && t.pausedAt) {

            const pauseDuration = now - t.pausedAt;

            t.startsAt += pauseDuration;
            t.endsAt += pauseDuration;
            t.pausedAt = null;
        }
    };

    // Blood room timer pause

    const updateBloodPause = () => {

        if (
            s.data.scene !== 'blood' ||
            !s.data.blood
        ) return;

        if (s.data.exited || isGamePaused(s)) {

            blood.pause(s.data.blood);

        } else {

            blood.resume(s.data.blood);
        }
    };

    // Start or continue a game
    action('game:enter', async (a, cb) => {

        const mode = a?.mode;

        if (!['new', 'continue'].includes(mode)) {
            return reply(cb, {
                success: false,
                message: 'Invalid game mode.'
            });
        }

        if (team.members.length < (team.max_members ?? 2)) {
            return reply(cb, {
                success: false,
                message: 'Your team needs two players.'
            });
        }

        const hasActiveGame = Object.entries(s.entered).some(
            ([r, socketId]) => s.sockets[r] === socketId
        );

        // Only the first player determines the game mode

        if (!hasActiveGame) {

            if (mode === 'new') {

                Object.assign(s.data, {
                    scene: 'GameScene',
                    positions: {},
                    opening: {
                        player1: false,
                        player2: false
                    },
                    graveyard: false,
                    reaction: 0,
                    laboratory: false,
                    blood: null,
                    maze: null,
                    timer: null,
                    started: true,
                    exited: false
                });

                s.ready = {};
                s.entered = {};
                setSharedPause(s, false);
                clearChat(io, id);

            } else {

                if (!s.data.started) {
                    return reply(cb, {
                        success: false,
                        message: 'No saved game found.'
                    });
                }

                if (s.data.exited) {
                    setSharedPause(s, false);
                }

                s.data.exited = false;
            }
        }

        s.entered[role] = socket.id;

        updateTimerPause();
        updateBloodPause();

        await save(id, s);

        broadcast();
        publishBlood();

        reply(cb, {
            success: true,
            session: view(s, role)
        });
    });

    // Pause or resume both players

    action('game:pause', async (a, cb) => {

        if (typeof a?.paused !== 'boolean') {
            return reply(cb, {
                success: false
            });
        }

        setSharedPause(s, a.paused);

        updateTimerPause();
        updateBloodPause();

        const t = s.data.timer;

        const roomExpired =
            t?.scene === s.data.scene &&
            t?.expired === true &&
            !roomSolved(t.scene);

        const bloodLost =
            s.data.scene === 'blood' &&
            s.data.blood?.status === 'lost';

        // Do not pause after time has expired

        if (a.paused && (roomExpired || bloodLost)) {

            setSharedPause(s, false);

            updateTimerPause();
            updateBloodPause();

            await save(id, s);

            broadcast();
            publishBlood();

            return reply(cb, {
                success: false,
                message: 'GAME OVER'
            });
        }

        await save(id, s);

        broadcast();
        publishBlood();

        reply(cb, {
            success: true,
            bothPaused: isGamePaused(s)
        });
    });

    // Exit game for both players

    action('game:exit', async (a, cb) => {

        s.data.exited = true;

        setSharedPause(s, false);

        s.ready = {};
        s.entered = {};

        updateTimerPause();
        updateBloodPause();

        await save(id, s);

        io.to(id).emit('game:exited');

        reply(cb, {
            success: true
        });
    });

    // Timer introduction

    const startIntro = (t, sc) => {

        const now = Date.now();

        t.introAt = now;
        t.closed = {};
        t.startsAt = now + TIMER_WAIT;
        t.endsAt = t.startsAt + TIMERS[sc];

        t.pausedAt =
            s.data.exited || isGamePaused(s)
                ? now
                : null;
    };

    action('timer:hint-seen', async (a, cb) => {

        const sc = s.data.scene;

        if (
            !TIMERS[sc] ||
            a?.scene !== sc ||
            roomSolved(sc) ||
            !TIMER_HINTS[sc].includes(a?.hint)
        ) {
            return reply(cb, {
                success: false
            });
        }

        let t = s.data.timer;

        if (!t || t.scene !== sc) {

            t = s.data.timer = {
                scene: sc,
                read: [],
                introAt: null,
                closed: {},
                startsAt: null,
                endsAt: null,
                pausedAt: null,
                expired: false,
                attempt: 0
            };
        }

        if (t.introAt) {
            return reply(cb, {
                success: true
            });
        }

        if (!t.read.includes(a.hint)) {
            t.read.push(a.hint);
        }

        if (
            TIMER_HINTS[sc].every(h => t.read.includes(h))
        ) {
            startIntro(t, sc);
        }

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });

    action('timer:intro-done', async (a, cb) => {

        const t = s.data.timer;

        if (
            !t ||
            t.scene !== s.data.scene ||
            !t.introAt ||
            t.expired
        ) {
            return reply(cb, {
                success: false
            });
        }

        t.closed[role] = true;

        const now = t.pausedAt || Date.now();

        if (now < t.startsAt) {
            t.startsAt = now;
            t.endsAt = now + TIMERS[t.scene];
        }

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });

    action('timer:retry', async (a, cb) => {

        const t = s.data.timer;

        if (
            !t ||
            !t.expired ||
            t.scene !== s.data.scene
        ) {
            return reply(cb, {
                success: false
            });
        }

        if (t.scene === 'GameScene') {
            s.data.graveyard = false;
        }

        if (t.scene === 'LaboratoryScene') {
            s.data.reaction = 0;
            s.data.laboratory = false;
        }

        const n = {
            scene: t.scene,
            read: t.read,
            expired: false,
            attempt: t.attempt + 1
        };

        startIntro(n, t.scene);

        s.data.timer = n;
        s.data.positions = {};
        s.ready = {};

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });

    const roomTimer = setInterval(() => {

        const t = s.data.timer;

        if (
            !active() ||
            s.data.exited ||
            isGamePaused(s) ||
            !t ||
            t.expired ||
            t.pausedAt ||
            !t.endsAt ||
            t.scene !== s.data.scene ||
            roomSolved(t.scene) ||
            Date.now() < t.endsAt
        ) return;

        t.expired = true;
        clearChat(io, id);

        save(id, s);

        broadcast();

    }, 500);

    socket.once('disconnect', () => {
        clearInterval(roomTimer);
    });

    // Blood room exit

    action('blood:exit', async (a, cb) => {

        if (
            s.data.scene !== 'blood' ||
            s.data.blood?.status !== 'won'
        ) {
            return reply(cb, {
                success: false
            });
        }

        s.data.scene = 'Hallway03Scene';
        s.data.positions = {};
        s.ready = {};

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });

    // Maze

    const mazeAction = (name, fn) => {

        action('maze:' + name, async (a, cb) => {

            if (s.data.scene !== 'MazeScene') {
                return reply(cb, {
                    success: false
                });
            }

            if (!s.data.maze) {
                s.data.maze = newMaze();
            }

            const success = fn(s.data.maze, a) !== false;

            if (success) {
                await save(id, s);
                broadcast();
            }

            reply(cb, {
                success
            });
        });
    };

    mazeAction('pickup', (m, a) => {

        const k = a?.keyId;

        if (
            m.caught ||
            m.escaped ||
            ![1, 2].includes(k) ||
            m.holders[k] ||
            [1, 2].some(i => m.holders[i] === role)
        ) return false;

        m.holders[k] = role;
    });

    mazeAction('insert', m => {

        const k = [1, 2].find(i =>
            m.holders[i] === role && !m.used[i]
        );

        if (m.caught || m.survivor || !k) {
            return false;
        }

        m.used[k] = true;

        if (k === m.realKeyId) {
            m.survivor = role;
        }
    });

    mazeAction('open-elevator', m => {

        if (
            m.caught ||
            m.survivor !== role
        ) return false;

        m.elevatorOpen = true;
    });

    mazeAction('escape', m => {

        if (
            m.caught ||
            m.escaped ||
            m.survivor !== role ||
            !m.elevatorOpen
        ) return false;

        m.escaped = true;
        s.data.escapes += 1;
        clearChat(io, id);
    });

    mazeAction('caught', (m, a) => {

        if (
            role !== 'player1' ||
            m.caught ||
            m.escaped ||
            !['player1', 'player2'].includes(a?.victim)
        ) return false;

        m.caught = a.victim;
        clearChat(io, id);
    });

    mazeAction('radio', m => {

        m.radio = (m.radio || 0) + 1;
    });

    mazeAction('retry', m => {

        if (!m.caught) {
            return false;
        }

        s.data.maze = newMaze(m.attempt + 1);
        s.data.positions = {};
    });

    // Creature synchronization

    socket.on('maze:creature', a => {

        if (
            !active() ||
            s.entered[role] !== socket.id ||
            s.data.exited ||
            isGamePaused(s) ||
            role !== 'player1' ||
            s.data.scene !== 'MazeScene' ||
            !a ||
            !Number.isFinite(a.x) ||
            !Number.isFinite(a.y)
        ) return;

        socket.to(id).emit('maze:creature', a);
    });

    // Check if the trial ended while disconnected

    if (
        !s.data.exited &&
        !isGamePaused(s) &&
        s.data.scene === 'blood' &&
        s.data.blood
    ) {
        if (blood.expire(s.data.blood)) {
            clearChat(io, id);
            await save(id, s);
        }
    }

    // Auto-save

    const timer = setInterval(() => {

        if (s.dirty) {
            save(id, s);
        }

    }, 2000);

    const bloodTimer = setInterval(() => {

        if (
            !active() ||
            s.data.exited ||
            isGamePaused(s) ||
            s.data.scene !== 'blood' ||
            !s.data.blood
        ) return;

        if (blood.expire(s.data.blood)) {

            clearChat(io, id);

            save(id, s);
        }

        if (
            s.data.blood.status === 'active' ||
            s.data.blood.status === 'lost'
        ) {
            socket.emit('blood:state', bloodView());
        }

    }, 250);

    socket.once('disconnect', () => {
        clearInterval(bloodTimer);
    });

    // Disconnect

    socket.on('disconnect', () => {

        clearInterval(timer);

        if (active()) {

            delete s.sockets[role];
            delete s.ready[role];
            delete s.entered[role];

            updateTimerPause();
            updateBloodPause();

            save(id, s);

            broadcast();
        }

        if (s.dirty) {
            save(id, s);
        }
    });

    // Assign player role

    updateTimerPause();
    updateBloodPause();

    await save(id, s);

    broadcast();

    socket.emit('game:role-assigned', {
        playerRole: role,
        teamId: id,
        session: view(s, role)
    });
}

module.exports = gameSocket;

module.exports.isChatBlocked = async id => {

    return (await load(id)).data.scene === 'blood';
};