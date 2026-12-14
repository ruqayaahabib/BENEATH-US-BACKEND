const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
        },
        levelNumber: {
            type: Number,
            required: true,
        },
        nextHallway: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Hallway'
        }
    }
)

const Room = mongoose.model("Room", roomSchema);

module.exports = Room;