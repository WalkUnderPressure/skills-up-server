"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Formats MONGO_URI and MONGO_NAME into a safe, human-readable string.
 * Masks credentials (username:password) if present in the URI.
 */
function getMongoAddressFromEnv(uri, dbName) {
    // 1. Hide username:password if present (e.g., mongodb+srv://user:pass@host -> mongodb+srv://***:***@host)
    const sanitizedUri = uri.replace(/\/\/(.*):(.*)@/, '//***:***@');
    // 2. Remove trailing slash if present
    const cleanUri = sanitizedUri.endsWith('/') ? sanitizedUri.slice(0, -1) : sanitizedUri;
    // 3. Append database name if provided and not already in URI
    const pathName = dbName ? `/${dbName}` : '';
    return `${cleanUri}${pathName}`;
}
exports.default = getMongoAddressFromEnv;
