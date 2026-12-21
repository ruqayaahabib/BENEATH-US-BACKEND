const rounds = [
    [10, 60],
    [20, 45],
    [30, 30],
    [40, 20]
];

const roles = ['player1', 'player2'];

function create() {
    return {
        status: 'waiting',
        currentRound: 0,
        collectiveContribution: 0,
        deadline: null,
        pausedAt: null,
        timeRemaining: 60,
        attempt: 0,

        players: Object.fromEntries(
            roles.map(r => [
                r,
                {
                    ready: false,
                    contribution: 0,
                    decision: null,
                    continued: false
                }
            ])
        ),

        history: [],
        failureReason: null
    };
}

function expire(b) {
    if (
        b.status === 'active' &&
        !b.pausedAt &&
        Date.now() >= b.deadline
    ) {
        b.status = 'lost';
        b.failureReason = 'TIME EXPIRED';
        b.timeRemaining = 0;
        b.deadline = null;

        return true;
    }

    return false;
}

// Pause the round timer
function pause(b) {
    if (b.status !== 'active' || b.pausedAt) {
        return;
    }

    if (expire(b)) {
        return;
    }

    b.pausedAt = Date.now();
}

// Resume the round timer
function resume(b) {
    if (!b.pausedAt) {
        return;
    }

    if (b.status === 'active') {
        const pauseDuration = Date.now() - b.pausedAt;

        b.deadline += pauseDuration;
    }

    b.pausedAt = null;
}

function start(b) {
    b.status = 'active';
    b.attempt++;
    b.timeRemaining = rounds[b.currentRound][1];
    b.deadline = Date.now() + b.timeRemaining * 1000;
    b.pausedAt = null;

    for (const p of Object.values(b.players)) {
        p.decision = null;
        p.continued = false;
    }
}

function act(b, r, type, a, connected) {
    if (b.pausedAt || expire(b)) {
        return false;
    }

    const p = b.players[r];

    if (type === 'ready' && b.status === 'waiting') {
        p.ready = true;

        if (roles.every(x => b.players[x].ready && connected[x])) {
            start(b);
        }

        return true;
    }

    if (
        type === 'decision' &&
        b.status === 'active' &&
        a?.attempt === b.attempt &&
        p.decision === null &&
        ['donate', 'transfer'].includes(a.decision)
    ) {
        p.decision = a.decision;

        if (roles.every(x => b.players[x].decision !== null)) {

            const [x, y] = roles.map(x => b.players[x]);

            const units = rounds[b.currentRound][0];

            const n =
                Number(x.decision === 'donate') +
                Number(y.decision === 'donate');

            const c = roles.map(r =>
                b.players[r].decision === 'donate'
                    ? units / n
                    : 0
            );

            x.contribution += c[0];
            y.contribution += c[1];

            b.collectiveContribution += c[0] + c[1];

            b.history.push({
                round: b.currentRound + 1,
                player1Decision: x.decision,
                player2Decision: y.decision,
                player1Contribution: c[0],
                player2Contribution: c[1],
                collectiveContribution: b.collectiveContribution
            });

            b.timeRemaining = Math.max(
                0,
                Math.ceil((b.deadline - Date.now()) / 1000)
            );

            b.deadline = null;

            if (x.contribution > 60 || y.contribution > 60) {

                b.status = 'lost';
                b.failureReason = 'CRITICAL EXTRACTION LIMIT EXCEEDED';

            } else {

                b.status = !n
                    ? 'retry'
                    : b.collectiveContribution >= 100
                        ? 'won'
                        : 'roundComplete';
            }
        }

        return true;
    }

    if (
        type === 'next' &&
        ['retry', 'roundComplete'].includes(b.status) &&
        a?.attempt === b.attempt
    ) {
        p.continued = true;

        if (roles.every(x => b.players[x].continued && connected[x])) {

            if (b.status === 'roundComplete') {
                b.currentRound++;
            }

            start(b);
        }

        return true;
    }

    return false;
}

function view(b, r) {

    const p = b.players[r];

    const q = b.players[
        r === 'player1' ? 'player2' : 'player1'
    ];

    const now = b.pausedAt || Date.now();

    return {
        status: b.status,
        round: b.currentRound + 1,
        totalRounds: 4,
        roundRequirement: rounds[b.currentRound][0],
        collectiveContribution: b.collectiveContribution,
        requiredContribution: 100,

        timeRemaining: b.status === 'active'
            ? Math.max(0, Math.ceil((b.deadline - now) / 1000))
            : b.timeRemaining,

        personalContribution: p.contribution,
        personalDecision: p.decision,
        ready: p.ready,
        companionReady: q.ready,
        companionSubmitted: q.decision !== null,
        continued: p.continued,
        attempt: b.attempt,
        failureReason: b.failureReason
    };
}

module.exports = {
    create,
    expire,
    act,
    view,
    pause,
    resume
};