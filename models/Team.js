const mongoose = require("mongoose");


const teamSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        description: {
            type: String,
        },

        max_members: {
            type: Number,
            required: true,
            default: 2,
            enum: [2]
        },
        members: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        }],
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        }
    }
)



const Team = mongoose.model("Team", teamSchema);

module.exports = Team;
