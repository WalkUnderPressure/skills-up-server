"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
// [Use as middleware] Check user authorization (now simple, update in future)
const authMiddleware = (req, res, next) => {
    var _a, _b, _c;
    const jwtSecretKey = process.env.JWT_SECRET_KEY;
    if (!jwtSecretKey) {
        return res.status(500).send({ error: "JWT secret key is not defined!" });
    }
    try {
        const token = (_b = (_a = req.cookies) === null || _a === void 0 ? void 0 : _a.token) !== null && _b !== void 0 ? _b : '';
        if (!token) {
            return res.status(401).send({ error: "No token provided!" });
        }
        const verified = jsonwebtoken_1.default.verify(token, jwtSecretKey);
        if (verified) {
            req.userId = verified.userId;
            req.user = {
                id: verified.userId,
                roles: (_c = verified.roles) !== null && _c !== void 0 ? _c : [],
            };
            return next();
        }
        else {
            return res.status(401).send({ error: "InvalidToken!" });
        }
    }
    catch (error) {
        return res.status(401).send({ error: error.message });
    }
};
exports.default = authMiddleware;
