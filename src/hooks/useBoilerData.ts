import { useState, useEffect } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { InstallationStatusResponse } from "@shared/types/status";

export type BoilerDataError = "noDataYet" | "loadFailed";

export function useBoilerData() {
    const [data, setData] = useState<InstallationStatusResponse | null>(null);
    const [loading, setLoading] = useState(true);
    /** i18n key under "index." */
    const [error, setError] = useState<BoilerDataError | null>(null);
    /** Time of the latest poll, or null if unknown */
    const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

    useEffect(() => {
        // Listen to the latest boiler reading document
        const unsubscribe = onSnapshot(
            doc(db, "boilerReadings", "latest"),
            (docSnap) => {
                if (docSnap.exists()) {
                    const docData = docSnap.data();
                    setData(docData.statusData as InstallationStatusResponse);

                    const parsed = docData.timestamp ? new Date(docData.timestamp) : null;
                    setLastUpdate(parsed && !isNaN(parsed.getTime()) ? parsed : null);

                    setError(null);
                } else {
                    setError("noDataYet");
                }
                setLoading(false);
            },
            (err) => {
                console.error("Error fetching boiler data:", err);
                setError("loadFailed");
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, []);

    return { data, loading, error, lastUpdate };
}
