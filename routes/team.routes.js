const express = require('express');
const router = express.Router();
const Team = require("../models/Team");
const verifyToken = require("../middleware/verifyToken");
const chatHistory = require('../services/chat-history.service')
const Progress = require('../models/MultiplayerProgress');

router.use(verifyToken)

// Create Team
router.post("/", async (req, res) => {
    try {
        const { name, description } = req.body
        const userId = req.user._id;

        const existingTeam = await Team.findOne({
            members: userId
        })

        if (existingTeam) {
            return res.status(400).json({
                message: "You are already a member of a team."
            })
        }

        const team = await Team.create({
            name,
            description,
            max_members: 2,
            members: [userId],
            createdBy: userId
        })

        return res.status(201).json(team)

    } catch (err) {
        console.error(err)

        if (err.code === 11000) {
            return res.status(409).json({
                message: "Team name already exists."
            })
        }

        if (err.name === "ValidationError") {
            return res.status(400).json({
                message: err.message
            })
        }

        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})

// Get All Teams
router.get("/", async (req, res) => {
    try {
        const teams = await Team.find().populate("members", "username").populate("createdBy", "username")
        return res.status(200).json(teams)

    } catch (err) {
        console.error(err)

        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})

// Get My Team
router.get("/my-team", async (req, res) => {
    try {
        const team = await Team.findOne({
            members: req.user._id
        }).populate("members", "username").populate("createdBy", "username");

        if (!team) {
            return res.status(404).json({
                message: "You are not a member of any team."
            });
        }
        return res.status(200).json(team);

    } catch (err) {
        console.error(err);

        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})

// Get My Team Progress
router.get('/my-team/progress', async (req, res) => {
    try {
        const team = await Team.findOne({
            members: req.user._id
        });

        if (!team) {
            return res.status(404).json({
                message: 'You are not a member of any team.'
            });
        }

        const progress = await Progress.findOne({
            teamId: team._id
        });

        const levels = {
            GameScene: 1,
            Hallway01Scene: 2,
            LaboratoryScene: 2,
            Hallway02Scene: 3,
            blood: 3,
            Hallway03Scene: 4,
            MazeScene: 4
        };

        const roomsCleared = [
            progress?.graveyard,
            progress?.laboratory,
            progress?.blood?.status === 'won',
            progress?.maze?.escaped
        ].filter(Boolean).length;

        const started = Boolean(
            progress?.started ||
            progress?.exited ||
            roomsCleared ||
            progress?.timer ||
            Object.keys(progress?.positions || {}).length ||
            (progress && progress.scene !== 'GameScene')
        );

        return res.status(200).json({
            roomsCleared,
            totalRooms: 4,
            currentLevel: started
                ? levels[progress.scene] ?? 1
                : null,
            escapes: Math.max(
                progress?.escapes ?? 0,
                progress?.maze?.escaped ? 1 : 0
            )
        });

    } catch (err) {
        console.error(err);

        return res.status(500).json({
            message: 'Unable to load game progress.'
        });
    }
});


// Get Team Details
router.get("/:teamId", async (req, res) => {
    try {
        const team = await Team.findById(req.params.teamId).populate("members", "username").populate("createdBy", "username")

        if (!team) {
            return res.status(404).json({
                message: "Team not found."
            })
        }
        return res.status(200).json(team)

    } 
    catch (err) {
        console.error(err)
        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})



// Update Team
router.put("/:teamId", async (req, res) => {
    try {
        const team = await Team.findById(req.params.teamId)

        if (!team) {
            return res.status(404).json({
                message: "Team not found."
            })
        }

        if (team.createdBy.toString() !== req.user._id) {
            return res.status(403).json({
                message: "Only the team creator can update the team."
            })
        }

        team.name = req.body.name
        team.description = req.body.description

        await team.save()
        return res.status(200).json(team)

    } catch (err) {
        console.error(err)

        if (err.code === 11000) {
            return res.status(409).json({
                message: "Team name already exists."
            })
        }
        if (err.name === "ValidationError") {
            return res.status(400).json({
                message: err.message
            })
        }
        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})



// Delete Team
router.delete("/:teamId", async (req, res) => {
    try {
        const team = await Team.findById(req.params.teamId)

        if (!team) {
            return res.status(404).json({
                message: "Team not found."
            })
        }

        if (team.createdBy.toString() !== req.user._id) {
            return res.status(403).json({
                message: "Only the team creator can delete the team."
            })
        }

        await Team.findByIdAndDelete(req.params.teamId)

        // Clear saved chat messages
        chatHistory.delete(team._id.toString())

        // Disconnect all players from the deleted team room
        const io = req.app.get('io')

        // Notify players to clear their chat
        io.to(team._id.toString()).emit('chat-cleared')

        io.to(team._id.toString()).emit('chat-unavailable')
        io.in(team._id.toString()).disconnectSockets(true)

        return res.status(200).json({
            message: "Team deleted successfully."
        })

    } 
    catch (err) {
        console.error(err)

        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})


// Join Team
router.post("/:teamId/join", async (req, res) => {
    try {
        const userId = req.user._id

        const existingTeam = await Team.findOne({
            members: userId
        })

        if (existingTeam) {
            return res.status(400).json({
                message: "You are already a member of a team."
            })
        }

        const team = await Team.findById(req.params.teamId)

        if (!team) {
            return res.status(404).json({
                message: "Team not found."
            })
        }

        if (team.members.length >= team.max_members) {
            return res.status(400).json({
                message: "Team is full."
            })
        }

        team.members.push(userId)
        await team.save()
        return res.status(200).json(team)

    } catch (err) {
        console.error(err)

        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})


// Leave Team
router.post("/:teamId/leave", async (req, res) => {
    try {
        const userId = req.user._id
        const team = await Team.findById(req.params.teamId)

        if (!team) {
            return res.status(404).json({
                message: "Team not found."
            })
        }

        if (!team.members.includes(userId)) {
            return res.status(400).json({
                message: "You are not a member of this team."
            })
        }

        if (team.createdBy.toString() === userId) {
            return res.status(400).json({
                message: "The team creator cannot leave the team."
            })
        }

        team.members.pull(userId)
        await team.save()

        // Clear chat history when team membership changes
        chatHistory.delete(team._id.toString())

        // Notify connected players to clear their chat
        req.app.get('io').to(team._id.toString()).emit('chat-cleared')

        // Disconnect the player from the old team room
        const io = req.app.get('io')
        const sockets = await io.in(team._id.toString()).fetchSockets()

        for (const playerSocket of sockets) {
            if (playerSocket.user._id.toString() === userId.toString()) {
                playerSocket.emit('chat-unavailable')
                playerSocket.disconnect(true)
            }
        }

        return res.status(200).json({
            message: "You left the team successfully."
        })

    } 
    
    catch (err) {
        console.error(err)
        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
})


module.exports = router;