const mongoose = require("mongoose");


const puzzleSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
        },
        type: {
            type: String,
            required: true,
        },
        
        solution: {
            type: String,
            required: true,
        },
        roomId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: true,
            unique: true,
        }
    }
)

const Puzzle = mongoose.model("Puzzle", puzzleSchema);

module.exports = Puzzle;