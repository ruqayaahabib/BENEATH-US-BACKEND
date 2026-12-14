const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
    {
        gameSessionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'GameSession',
            required: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        itemId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Item',
            required: true,
        },
        collectedAt: {
            type: Date,
            default: Date.now,
        }
    }
)

const Inventory = mongoose.model("Inventory", inventorySchema);

module.exports = Inventory;