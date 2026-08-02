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
const ProfileModel_1 = require("../models/ProfileModel");
const router = express_1.default.Router();
// /profiles/:userId
router.get('/:userId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId } = req.params;
    try {
        const profile = yield ProfileModel_1.ProfileModel.findOne({ userId });
        return res.json(profile);
    }
    catch (error) {
        return res.json({
            error: "Can't find profile with provided userId"
        });
    }
}));
// /profiles/:userId
router.patch('/:userId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userId } = req.params;
    const updateProfileData = req.body;
    const profile = yield ProfileModel_1.ProfileModel.findOneAndUpdate({ userId }, { $set: updateProfileData }, { upsert: false, returnDocument: 'after' });
    return res.json(profile);
}));
exports.default = router;
