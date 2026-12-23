const mongoose = require('mongoose');

const schema = new mongoose.Schema({

    teamId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        unique: true
    },

    scene: {
        type: String,
        default: 'GameScene'
    },

    positions: {
        type: mongoose.Schema.Types.Mixed,
        default: () => ({})
    },
    opening: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },

    graveyard: {
        type: Boolean,
        default: false
    },

    reaction: {
        type: Number,
        default: 0
    },

    laboratory: {
        type: Boolean,
        default: false
    },

    blood: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },

    maze: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },

    timer: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },

    exited: {
        type: Boolean,
        default: false
    },
    started: {
        type: Boolean,
        default: false
    },
    escapes: {
        type: Number,
        default: 0
    }

}, { timestamps: true });

module.exports = mongoose.model('MultiplayerProgress', schema);