const {
    getPlayerRole
} = require('../services/game-session.service');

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

    console.log(
        `${socket.user.username} assigned as ${playerRole}`
    );
}

module.exports = gameSocket;