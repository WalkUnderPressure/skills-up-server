"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = require("mongoose");
const createObjectId = (fromId) => {
    if (fromId && mongoose_1.Types.ObjectId.isValid(fromId)) {
        return new mongoose_1.Types.ObjectId(fromId);
    }
    return new mongoose_1.Types.ObjectId();
};
exports.default = createObjectId;
