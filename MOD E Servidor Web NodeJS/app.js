const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const morgan = require('morgan');
const bodyParser = require('body-parser');
const cors = require('cors');

const juegoService = require('./services/juegoService');
const { configurarJuegoSocket } = require('./sockets/juegoSocket');

const app = express();
const server = http.createServer(app);

// Origenes permitidos para clientes locales (React, Python y Arduino)
const allowedOrigins = [
	'http://localhost:3010',
	'http://localhost:5173',
	'https://172.16.184.90:3010',
	'http://172.16.185.131:3010'
];
const localNetworkOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|172\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i;

const corsOptions = {
	origin(origin, callback) {
		if (!origin || allowedOrigins.includes(origin) || localNetworkOriginPattern.test(origin)) {
			callback(null, true);
		} else {
			callback(new Error('Not allowed by CORS'));
		}
	},
	methods: ['GET', 'POST', 'PUT', 'DELETE']
};

const io = new Server(server, { cors: corsOptions });
app.set('io', io);
configurarJuegoSocket(io, juegoService);

app.set('port', process.env.PORT || 3010);

app.use(morgan('dev'));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(cors(corsOptions));

require('./routes/juegoRoutes')(app);
require('./routes/partidasRoutes')(app);
require('./routes/reglasRoutes')(app);
require('./legacy/userRoutes')(app);

server.listen(app.get('port'), '0.0.0.0', () => {
	console.log(`server on port ${app.get('port')} (HTTP + Socket.IO)`);
	juegoService.inicializarDesdeBD();
});
