const {
    getPlayerRole
} = require('../services/game-session.service');
const solvedTeams = new Set();

const correctSequence = [
    'cross',
    'skull',
    'circleCross',
    'triangle',
    'crescent',
    'diamond'
];
function gameSocket(io, socket, team) {
    const playerRole = getPlayerRole(
        team,
        socket.user._id
    );

    if (!playerRole) return;

    socket.playerRole = playerRole;

    // Assign player role
    socket.emit('game:role-assigned', {
        playerRole: socket.playerRole,
        teamId: socket.teamId
    });

    // Allow frontend to request its role
    socket.on('game:get-role', (callback) => {
        if (typeof callback === 'function') {
            callback({
                playerRole: socket.playerRole,
                teamId: socket.teamId
            });
        }
    });

    // Receive and relay player movement
    socket.on('player:move', (data) => {
        if (!socket.teamId || !data) return;

        const {
            x,
            y,
            direction,
            isMoving,
            scene
        } = data;

        // Validate movement data
        if (
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            !['up', 'down', 'left', 'right'].includes(direction) ||
            typeof isMoving !== 'boolean' ||
            typeof scene !== 'string'
        ) {
            return;
        }

        // Send movement to the teammate
        socket.to(socket.teamId).emit('player:moved', {
            playerRole: socket.playerRole,
            x,
            y,
            direction,
            isMoving,
            scene
        });
    });
// Validate terminal submission
socket.on('graveyard:submit', (sequence, callback) => {
    if (typeof callback !== 'function') return;

    const isCorrect =
        Array.isArray(sequence) &&
        sequence.length === correctSequence.length &&
        correctSequence.every(
            (symbol, index) => symbol === sequence[index]
        );

    if (!isCorrect) {
        callback({ success: false });
        return;
    }

    solvedTeams.add(socket.teamId);

    // Notify both players
    io.to(socket.teamId).emit('graveyard:solved');

    callback({ success: true });
});

// Retrieve existing puzzle state
socket.on('graveyard:get-state', (callback) => {
    if (typeof callback !== 'function') return;

    callback({
        isSolved: solvedTeams.has(socket.teamId)
    });
});
    console.log(
        `${socket.user.username} assigned as ${playerRole}`
    );
}

module.exports = gameSocket;