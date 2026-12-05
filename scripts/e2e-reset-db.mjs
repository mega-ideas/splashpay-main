// Wipe the end-to-end test database (never the dev one) before the test server starts.
import { rmSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(".data", "pglite-e2e");
rmSync(dir, { recursive: true, force: true });
console.log(`Reset ${path.relative(process.cwd(), dir)}`);
