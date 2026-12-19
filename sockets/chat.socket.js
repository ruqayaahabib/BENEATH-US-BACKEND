const Team = require('../models/Team')
const gameSocket = require('./game.socket')
const chatHistory = require('../services/chat-history.service')
const { randomUUID } = require('crypto')

function chatSocket(io, socket) {
    // Retrieve saved chat messages
    socket.on('get-chat-history', async (callback) => {
        if (typeof callback !== 'function') return

        try {
            const team = await Team.findOne({
                _id: socket.teamId,
                members: socket.user._id
            })

            if (!team || !socket.connected) {
                return callback([])
            }

            if (await gameSocket.isChatBlocked(socket.teamId)) {
                return callback([])
            }
            callback(chatHistory.get(socket.teamId) || [])

        }
        catch (err) {
            console.log('Chat history error:', err.message)
            callback([])
        }
    })
    socket.on('send-message', async (data, callback) => {

        try {
            if (!data || typeof data.text !== 'string') return
            if (typeof data.id !== 'string' || data.id.length !== 36) return

            const messageId = data.id
            const text = data.text.trim()

            if (!text || text.length > 200) return

            if (!socket.teamId) return

            const team = await Team.findOne({
                _id: socket.teamId,
                members: socket.user._id
            })

            if (!team || !socket.connected) return

            if (await gameSocket.isChatBlocked(socket.teamId)) {
                if (typeof callback === 'function') callback({ success: false, message: 'CHAT DISABLED DURING BLOOD TRIAL' });
                return;
            }

            // Check if the message was already delivered
            const existingMessage = chatHistory.get(socket.teamId)?.find(item =>
                item.messageId === messageId &&
                item.senderId.toString() === socket.user._id.toString()
            )

            if (existingMessage) {
                if (typeof callback === 'function') {
                    callback({ success: true })
                }
                return
            }
            const newMessage = {
                id: randomUUID(),
                messageId: messageId,
                senderId: socket.user._id,
                sender: socket.user.username,
                text: text,
                createdAt: new Date()
            }

            // Save messages temporarily for each team
            if (!chatHistory.has(socket.teamId)) {
                chatHistory.set(socket.teamId, [])
            }

            chatHistory.get(socket.teamId).push(newMessage)

            // Limit saved messages to 200 per team
            if (chatHistory.get(socket.teamId).length > 200) {
                chatHistory.get(socket.teamId).shift()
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