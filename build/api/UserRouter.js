"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const UserModel_1 = require("../models/UserModel");
const router = express_1.default.Router();
// /users/:userId
router.get('/:userId', (req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId } = req.params;
    if (userId === 'me') {
        return next();
    }
    try {
        const user = yield UserModel_1.UserModel.findOne({ _id: userId });
        return res.json(user);
    }
    catch (error) {
        return res.json({
            error: "Can't find user with provided userId"
        });
    }
}));
// /users/me
router.get('/me', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id: userId } = req.user;
    try {
        const user = yield UserModel_1.UserModel.findOne({ _id: userId });
        return res.json(user);
    }
    catch (error) {
        return res.json({
            error: "Can't find user"
        });
    }
}));
// /users/:userId
router.patch('/:userId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId } = req.params;
    const updateUserData = req.body;
    const currentUser = yield UserModel_1.UserModel.findById(userId);
    if (!currentUser) {
        return res.status(404).json({ message: 'User not found' });
    }
    const mergedSettings = Object.assign(Object.assign({}, currentUser.settings), updateUserData.settings);
    const mergedFeatures = Object.assign(Object.assign({}, currentUser.features), updateUserData.features);
    const mergedJsonSettings = Object.assign(Object.assign({}, currentUser.jsonSettings), updateUserData.jsonSettings);
    const newUserData = Object.assign(Object.assign({}, updateUserData), { settings: mergedSettings, features: mergedFeatures, jsonSettings: mergedJsonSettings });
    const user = yield UserModel_1.UserModel.findOneAndUpdate({ _id: userId }, { $set: newUserData }, { upsert: false, returnDocument: 'after' });
    if (!user) {
        return res.status(403).json({ status: 403, message: 'User with provided credentials not found!' });
    }
    return res.json(user);
}));
exports.default = router;
