const mongoose = require("mongoose");

const hallwaySchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        nextRoom: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: true,
        }
    }
)

const Hallway = mongoose.model("Hallway", hallwaySchema);

module.exports = Hallway;