"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const os_1 = __importDefault(require("os"));
function getLanIpAddress() {
    const interfaces = os_1.default.networkInterfaces();
    for (const interfaceName in interfaces) {
        const networkInterfaceList = interfaces[interfaceName];
        if (!networkInterfaceList)
            continue;
        for (const iface of networkInterfaceList) {
            const isIPv4 = iface.family === 'IPv4' || iface.family === 4;
            if (isIPv4 && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}
exports.default = getLanIpAddress;
