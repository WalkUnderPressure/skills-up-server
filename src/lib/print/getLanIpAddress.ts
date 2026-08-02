import os from 'os';

function getLanIpAddress(): string {
  const interfaces = os.networkInterfaces();

  for (const interfaceName in interfaces) {
    const networkInterfaceList = interfaces[interfaceName];
    if (!networkInterfaceList) continue;

    for (const iface of networkInterfaceList) {
      const isIPv4 = iface.family === 'IPv4' || (iface.family as unknown) === 4;
      if (isIPv4 && !iface.internal) {
        return iface.address;
      }
    }
  }

  return '127.0.0.1';
}

export default getLanIpAddress;
