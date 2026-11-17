import { createProductionApp } from './runtime.js';

const port = Number(process.env.PORT) || 3001;

createProductionApp().listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
