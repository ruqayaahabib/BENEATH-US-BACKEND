const { getPlayerRole } = require('../services/game-session.service');
const Progress = require('../models/MultiplayerProgress');
const blood = require('../services/blood-game.service');

const sessions = new Map();

// Graveyard puzzle
const sequence = [
    'cross',
    'skull',
    'circleCross',
    'triangle',
    'crescent',
    'diamond'
];

// Laboratory puzzle
const values = [0, 3, 6, 9, 4, 8, 11];
const targets = [8, 5, 7, 6, 4];

// Scene transitions
const next = {
    GameScene: 'Hallway01Scene',
    Hallway01Scene: 'LaboratoryScene',
    LaboratoryScene: 'Hallway02Scene',
    Hallway02Scene: 'blood',
    Hallway03Scene: 'MazeScene'
};


// ========================================
// SESSION MANAGEMENT
// ========================================

function view(s, role) {
    const { blood: secret, ...publicData } = s.data;

    return {
        ...publicData,
        scene: s.data.scene === 'blood'
            ? (
                role === 'player1'
                    ? 'BloodRoomAScene'
                    : 'BloodRoomBScene'
            )
            : s.data.scene
    };
}


async function load(id) {
    if (!sessions.has(id)) {
        sessions.set(
            id,
            (async () => {
                const doc = await Progress.findOneAndUpdate(
                    { teamId: id },
                    {
                        $setOnInsert: {
                            teamId: id
                        }
                    },
                    {
                        upsert: true,
                        new: true,
                        setDefaultsOnInsert: true
                    }
                );

                return {
                    data: {
                        scene: doc.scene,
                        positions: doc.positions || {},
                        graveyard: doc.graveyard,
                        reaction: doc.reaction,
                        laboratory: doc.laboratory,
                        blood: doc.blood || null
                    },

                    queue: Promise.resolve(),
                    dirty: false,
                    ready: {},
                    sockets: {}
                };

            })().catch(error => {
                sessions.delete(id);
                throw error;
            })
        );
    }

    return sessions.get(id);
}


function save(id, s) {
    const snapshot = JSON.parse(
        JSON.stringify(s.data)
    );

    s.dirty = false;

    const job = s.queue
        .catch(() => {})
        .then(() =>
            Progress.updateOne(
                { teamId: id },
                { $set: snapshot }
            )
        );

    s.queue = job;

    job.catch(error => {
        s.dirty = true;
        console.error(error);
    });

    return job;
}


// ========================================
// GAME SOCKET
// ========================================

async function gameSocket(io, socket, team) {

    const role = getPlayerRole(
        team,
        socket.user._id
    );

    if (!role) return;

    const id = socket.teamId;
    const s = await load(id);

    if (!socket.connected) return;

    socket.playerRole = role;
    s.sockets[role] = socket.id;

    delete s.ready[role];


    // ========================================
    // SOCKET HELPERS
    // ========================================

    const active = () => {
        return s.sockets[role] === socket.id;
    };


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

            try {
                await fn(data, cb);

            } catch (error) {
                console.error(error);

                reply(cb, {
                    success: false,
                    message: 'SERVER ERROR'
                });
            }
        });
    };


    // ========================================
    // PLAYER ROLE AND GAME STATE
    // ========================================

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


    // ========================================
    // GRAVEYARD PUZZLE
    // ========================================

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


    // ========================================
    // LABORATORY REACTION PUZZLE
    // ========================================

    action('lab:reaction', async (a, cb) => {

        const n = s.data.reaction;

        if (
            s.data.scene !== 'LaboratoryScene' ||
            n >= 5 ||
            a?.index !== n ||
            !Array.isArray(a.ids) ||
            a.ids.length !== 2 ||
            a.ids.some(
                i => !Number.isInteger(i) || i < 1 || i > 6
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


    // ========================================
    // LABORATORY PASSWORD
    // ========================================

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


    // ========================================
    // MULTIPLAYER MOVEMENT
    // ========================================

    socket.on('player:move', a => {

        if (
            !active() ||
            !a ||
            a.scene !== s.data.scene ||
            !Number.isFinite(a.x) ||
            !Number.isFinite(a.y) ||
            !['up', 'down', 'left', 'right'].includes(
                a.direction
            ) ||
            typeof a.isMoving !== 'boolean'
        ) {
            return;
        }

        s.data.positions[role] = {
            ...a
        };

        s.dirty = true;

        socket.to(id).emit('player:moved', {
            ...a,
            playerRole: role
        });
    });


    // ========================================
    // SHARED SCENE TRANSITIONS
    // ========================================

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

        // Wait until both players are ready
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

        // Make sure the required puzzle is solved
        if (
            (a.scene === 'GameScene' && !s.data.graveyard) ||
            (a.scene === 'LaboratoryScene' && !s.data.laboratory)
        ) {
            return reply(cb, {
                success: false
            });
        }

        // Move to the next scene
        s.data.scene = next[a.scene];

        s.data.positions = {};
        s.ready = {};

        await save(id, s);

        broadcast();

        reply(cb, {
            success: true
        });
    });



    action('blood:exit', async (a, cb) => {

        // Make sure the blood trial is completed
        if (
            s.data.scene !== 'blood' ||
            s.data.blood?.status !== 'won'
        ) {
            return reply(cb, {
                success: false
            });
        }

        // Move both players to Hallway 03
        s.data.scene = 'Hallway03Scene';

        // Clear previous positions and readiness
        s.data.positions = {};
        s.ready = {};

        // Save the new scene
        await save(id, s);

        // Notify both players
        broadcast();

        reply(cb, {
            success: true
        });
    });



    const bloodView = () => {
        return s.data.scene === 'blood' && s.data.blood
            ? blood.view(s.data.blood, role)
            : null;
    };


    const publishBlood = () => {

        if (
            s.data.scene !== 'blood' ||
            !s.data.blood
        ) {
            return;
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

            // Initialize the blood game
            if (!s.data.blood) {
                s.data.blood = blood.create();
            }

            const expired = blood.expire(
                s.data.blood
            );

            const success = !expired && blood.act(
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



    if (
        s.data.scene === 'blood' &&
        s.data.blood &&
        blood.expire(s.data.blood)
    ) {
        await save(id, s);
    }


    const timer = setInterval(() => {

        if (s.dirty) {
            save(id, s);
        }

    }, 2000);



    const bloodTimer = setInterval(() => {

        if (
            !active() ||
            s.data.scene !== 'blood' ||
            !s.data.blood
        ) {
            return;
        }

        if (blood.expire(s.data.blood)) {
            save(id, s);
        }

        if (
            s.data.blood.status === 'active' ||
            s.data.blood.status === 'lost'
        ) {
            socket.emit(
                'blood:state',
                bloodView()
            );
        }

    }, 250);



    socket.once('disconnect', () => {
        clearInterval(bloodTimer);
    });


    socket.on('disconnect', () => {

        clearInterval(timer);

        if (active()) {
            delete s.sockets[role];
            delete s.ready[role];
        }

        if (s.dirty) {
            save(id, s);
        }
    });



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