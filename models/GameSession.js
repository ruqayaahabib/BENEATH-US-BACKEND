const mongoose = require("mongoose");

const gameSessionSchema = new mongoose.Schema(
    {
        teamId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Team',
            required: true,
        },
        currentRoom: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: true,
        },
        solvedPuzzles: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Puzzle'
        }],
        status: {
            type: String,
            enum: ['playing', 'completed', 'failed'],
            default: 'playing',
        },
        startedAt: {
            type: Date,
            default: Date.now,
        },
        endedAt: {
            type: Date,
        }
 
 
    }
)

const GameSession = mongoose.model("GameSession", gameSessionSchema);


module.exports = GameSession;