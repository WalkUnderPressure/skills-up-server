"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mockQuery = mockQuery;
/**
 * Behaves like a Mongoose Query: chainable methods return itself,
 * and awaiting it (or calling .exec()) yields `result`.
 */
function mockQuery(result) {
    const query = {
        populate: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(result),
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    return query;
}
