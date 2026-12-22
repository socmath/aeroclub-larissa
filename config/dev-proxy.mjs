import emyProxy from './emy-proxy.mjs';

const englishPort = process.env.AEROCLUB_EN_DEV_PORT ?? '4201';

export default {
  ...emyProxy,
  '^/en(?:/|\\?|$)': {
    target: `http://127.0.0.1:${englishPort}`,
    changeOrigin: true,
    ws: true,
  },
};
