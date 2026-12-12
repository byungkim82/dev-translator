// Runs run.ts through Vite so it can import the app's own TypeScript modules.
import { runnerImport } from "vite";

const { module } = await runnerImport("./scripts/model-eval/run.ts", { configFile: false });
await module.main();
