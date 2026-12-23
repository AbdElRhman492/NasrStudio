/** Remotion Studio listens on the whole network and has no option against it. Here it is made to answer this computer only. */
const net = require('node:net');
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (options, ...rest) {
  const open = options && typeof options === 'object' && (options.host === '::' || options.host === '0.0.0.0');
  return listen.call(this, open ? { ...options, host: '127.0.0.1' } : options, ...rest);
};
