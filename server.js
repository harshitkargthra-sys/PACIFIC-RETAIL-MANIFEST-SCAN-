const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve the static HTML/CSS/JS files
app.use(express.static(__dirname));

// Global state stored in memory of the server
let globalManifestData = [];

io.on('connection', (socket) => {
    console.log('A device connected:', socket.id);
    
    // 1. Upon connection, immediately send the current manifest to the newly connected device
    socket.emit('syncData', globalManifestData);

    // 2. When a device loads new data (from PDF or Text), it broadcasts this new data to everyone
    socket.on('loadData', (newData) => {
        globalManifestData = newData;
        // Broadcast to all clients (including the sender, to confirm)
        io.emit('syncData', globalManifestData);
    });

    // 3. When a device verifies an order, it updates the global state and broadcasts it
    socket.on('verifyOrder', (id) => {
        const itemIndex = globalManifestData.findIndex(r => r.id === id);
        if (itemIndex !== -1) {
            globalManifestData[itemIndex].verified = true;
            
            // Broadcast the specific ID that was verified to update UI instantly without reloading full table
            io.emit('itemVerified', id);
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`================================`);
    console.log(`REAL-TIME SERVER STARTED`);
    console.log(`Listening on http://localhost:${PORT}`);
    console.log(`================================`);
});
