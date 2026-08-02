import getMongoAddressFromEnv from './getMongoAddressFromEnv';
import getLanIpAddress from './getLanIpAddress';

export const logMongoConnection = (uri: string, dbName?: string) => {
    const dbConnectionUrl = getMongoAddressFromEnv(uri, dbName);

    console.info(`🍃 MongoDB Connected: ${dbConnectionUrl}`, '\n');
}

export const logServerConnection = (port: string | number) => {
    const lanIp = getLanIpAddress();

    console.info('🚀 Server running and accessible at:');
    console.info(`  > Local:   http://localhost:${port}`);
    console.info(`  > Network: http://${lanIp}:${port}`);
}
