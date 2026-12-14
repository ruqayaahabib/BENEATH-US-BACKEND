const mongoose = require("mongoose");


const itemSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
        },

        roomId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: true,
        },
        image: {
            type: String,
        },

        isCollectible: {
            type: Boolean,
            default: false,
        }
    }
)

const Item = mongoose.model("Item", itemSchema);

module.exports = Item;