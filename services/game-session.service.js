function getPlayerRole(team, userId) {
    const id = userId.toString();

    const isMember = team.members.some(
        member => member.toString() === id
    );

    if (!isMember) {
        return null;
    }

    if (team.createdBy.toString() === id) {
        return 'player1';
    }

    return 'player2';
}

module.exports = {
    getPlayerRole
};