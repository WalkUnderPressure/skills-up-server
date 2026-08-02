"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logServerConnection = exports.logMongoConnection = void 0;
const getMongoAddressFromEnv_1 = __importDefault(require("./getMongoAddressFromEnv"));
const getLanIpAddress_1 = __importDefault(require("./getLanIpAddress"));
const logMongoConnection = (uri, dbName) => {
    const dbConnectionUrl = (0, getMongoAddressFromEnv_1.default)(uri, dbName);
    console.info(`🍃 MongoDB Connected: ${dbConnectionUrl}`, '\n');
};
exports.logMongoConnection = logMongoConnection;
const logServerConnection = (port) => {
    const lanIp = (0, getLanIpAddress_1.default)();
    console.info('🚀 Server running and accessible at:');
    console.info(`  > Local:   http://localhost:${port}`);
    console.info(`  > Network: http://${lanIp}:${port}`);
};
exports.logServerConnection = logServerConnection;
