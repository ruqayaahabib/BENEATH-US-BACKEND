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
    socket.emit('game:role-assigned', {
    playerRole: socket.playerRole,
    teamId: socket.teamId
});

    socket.on('game:get-role', (callback) => {
        if (typeof callback === 'function') {
            callback({
                playerRole: socket.playerRole,
                teamId: socket.teamId
            });
        }
    });

    console.log(
        `${socket.user.username} assigned as ${playerRole}`
    );
}

module.exports = gameSocket;