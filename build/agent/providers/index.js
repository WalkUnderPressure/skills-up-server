"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAiProvider = createAiProvider;
const mockProvider_1 = require("./mockProvider");
function createAiProvider(providerName, mockScenario) {
    var _a;
    if (providerName === void 0) { providerName = (_a = process.env.AI_PROVIDER) !== null && _a !== void 0 ? _a : 'mock'; }
    if (mockScenario === void 0) { mockScenario = 'success'; }
    if (providerName === 'mock') {
        return new mockProvider_1.MockProvider(mockScenario);
    }
    throw new Error(`Unsupported AI provider: ${providerName}`);
}
