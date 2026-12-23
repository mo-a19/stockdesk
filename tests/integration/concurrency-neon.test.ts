import { concurrencyTests } from "../helpers/concurrency";

// The same tests with Neon's own driver, which the app uses in production.
concurrencyTests("neon");
