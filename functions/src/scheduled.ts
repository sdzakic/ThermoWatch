import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import * as logger from "firebase-functions/logger";
import { Timestamp } from "firebase-admin/firestore";
import { db } from "./firebase";
import { getBoilerDataWithAuth } from "./centrometal-api";
import {
    BoilerHistoryDoc,
    HISTORY_COLLECTION,
    HISTORY_RETENTION_DAYS,
    POLL_INTERVAL_MINUTES,
    toHistoryFields,
} from "../../shared/types";

const centrometalEmail = defineSecret("CENTROMETAL_EMAIL");
const centrometalPassword = defineSecret("CENTROMETAL_PASSWORD");

const RETENTION_MS = HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const pollBoilerData = onSchedule(
    {
        schedule: `every ${POLL_INTERVAL_MINUTES} minutes`,
        secrets: [centrometalEmail, centrometalPassword],
    },
    async () => {
        const email = centrometalEmail.value();
        const password = centrometalPassword.value();

        if (!email || !password) {
            logger.error("CENTROMETAL_EMAIL or CENTROMETAL_PASSWORD not configured.");
            return;
        }

        try {
            logger.info("Scheduled poll: fetching boiler data...");
            const result = await getBoilerDataWithAuth(email, password);

            const now = new Date();
            const timestamp = now.toISOString();

            // Full status blob, overwritten each poll; read by the dashboard's live view.
            const latest = {
                timestamp,
                installationId: result.installationId,
                statusData: result.statusData,
                fromCache: result.fromCache,
            };

            const installation =
                result.statusData[String(result.installationId)] ??
                Object.values(result.statusData)[0];

            const writes: Promise<unknown>[] = [
                db.collection("boilerReadings").doc("latest").set(latest),
            ];

            if (installation?.params) {
                const historyDoc: BoilerHistoryDoc<Timestamp> = {
                    ts: Timestamp.fromDate(now),
                    expireAt: Timestamp.fromMillis(now.getTime() + RETENTION_MS),
                    ...toHistoryFields(installation.params),
                };
                writes.push(db.collection(HISTORY_COLLECTION).doc(timestamp).set(historyDoc));
            } else {
                logger.warn("Status response had no installation params; skipping history write.");
            }

            await Promise.all(writes);

            logger.info(`Scheduled poll complete. Saved reading at ${timestamp}`);
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            logger.error("Scheduled poll failed:", errorMessage);
        }
    }
);
