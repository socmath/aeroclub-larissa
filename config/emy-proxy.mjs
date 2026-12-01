import { readFileSync } from 'node:fs';
import { Agent } from 'node:https';
import { getCACertificates } from 'node:tls';

const emyIntermediate = readFileSync(
  new URL('./tls/rapidssl-tls-rsa-ca-g1.pem', import.meta.url),
  'utf8',
);

export default {
  '^/api/(?:aviation/airports|forecasts|cities/[0-9]+/measurements(?:Ship)?)(?:\\?.*)?$': {
    target: 'https://api.emy.gr',
    changeOrigin: true,
    secure: true,
    agent: new Agent({ ca: [...getCACertificates(), emyIntermediate] }),
    rewrite: (path) => path.replace(/^\/api\//, '/api/microstep/'),
    configure(proxy) {
      proxy.on('proxyReq', (request) => {
        request.removeHeader('cookie');
        request.removeHeader('authorization');
      });
      proxy.on('proxyRes', (response) => {
        delete response.headers['set-cookie'];
      });
    },
  },
};
