import config from './playwright.config'
const local = {
  ...config,
  webServer: { command: 'npm run start -- --hostname 127.0.0.1 --port 3093', port: 3093 },
  use: { ...config.use, baseURL: 'http://127.0.0.1:3093', channel: 'chrome' },
}
export default local
