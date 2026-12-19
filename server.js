// imports
const connectToDB = require('./config/db.js')
const express = require("express") //importing express package
const app = express() // creates a express application
const dotenv = require("dotenv").config() //this allows me to use my .env values in this file
const morgan = require('morgan')
const cors = require('cors')
const http = require('http')
const { Server } = require('socket.io')
const verifySocketToken = require('./middleware/verify-socket-token')
const Team = require('./models/Team')
const chatSocket = require('./sockets/chat.socket')
const gameSocket = require('./sockets/game.socket')

// Routes Import
const authRoutes = require('./routes/auth.routes')
const teamRoutes = require('./routes/team.routes')

// Socket.IO Setup
const server = http.createServer(app)

const io = new Server(server, {
    cors: {
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
        methods: ['GET', 'POST']
    }
})

// Make Socket.IO available in routes
app.set('io', io)

// Middleware
app.use(
    cors({
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
    })
);
app.use(express.json())
app.use(morgan('dev'))



// Routes
app.use('/auth',authRoutes)
app.use('/teams', teamRoutes)

// Socket Authentication
io.use(verifySocketToken)

// Socket Connection
io.on('connection', async (socket) => {
    console.log('Player connected:', socket.user.username)

    socket.on('disconnect', () => {
        console.log('Player disconnected:', socket.user.username)
    })

    try {
        const team = await Team.findOne({
            members: socket.user._id
        })
        if (!team) {
            console.log('Player has no team:', socket.user.username)
            socket.emit('chat-unavailable')
            return
        }
        if (!socket.connected) return

        const roomId = team._id.toString()
        await socket.join(roomId)
        socket.teamId = roomId
        chatSocket(io, socket)
        // Notify the player that the chat room is ready
        socket.emit('chat-ready')
        await gameSocket(io, socket, team)
        console.log(`${socket.user.username} joined room: ${roomId}`)

    } catch (err) {
        console.log('Error joining team room:', err.message)
        socket.emit('chat-unavailable')
    }

})

// connect to database and listen on Port 3000
async function startServer() {
    const PORT = process.env.PORT || 3000;
    await connectToDB();

    server.listen(PORT, () => {
        console.log(`App is running on port ${PORT}`);
    });
}
startServer();