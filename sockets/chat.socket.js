const Team = require('../models/Team')

function chatSocket(io, socket) {
    socket.on('send-message', async (message, callback) => {

        try {
            if (typeof message !== 'string') return

            const text = message.trim()

            if (!text || text.length > 200) return

            if (!socket.teamId) return

            const team = await Team.findOne({
                _id: socket.teamId,
                members: socket.user._id
            })

            if (!team || !socket.connected) return

            const newMessage = {
                senderId: socket.user._id,
                sender: socket.user.username,
                text: text,
                createdAt: new Date()
            }

            io.to(socket.teamId).emit('receive-message', newMessage)

            if (typeof callback === 'function') {
                callback({ success: true })
            }

        } catch (err) {
            console.log('Chat error:', err.message)
        }

    })

}

module.exports = chatSocket