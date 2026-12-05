import { setGlobalOptions } from "firebase-functions/v2";

setGlobalOptions({
    maxInstances: 1,
    region: "europe-west1",
    timeoutSeconds: 60,
    memory: "256MiB",
});

export { pollBoilerData } from "./scheduled";
