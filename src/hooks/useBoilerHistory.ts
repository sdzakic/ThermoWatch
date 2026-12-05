import { useEffect, useState } from "react";
import { Timestamp, collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { HISTORY_COLLECTION } from "../../shared/types/history";
import { RANGE_MS, toHistoryPoint, type HistoryPoint, type HistoryRange } from "@/lib/history";

interface HistoryState {
    range: HistoryRange | null;
    points: HistoryPoint[];
    error: string | null;
}

/**
 * Subscribes to `boilerHistory` docs with ts >= now - range, ordered by ts.
 * While a new range is loading, the previous points are still returned (with loading=true);
 * callers should clip them to the active window.
 */
export function useBoilerHistory(range: HistoryRange) {
    const [state, setState] = useState<HistoryState>({ range: null, points: [], error: null });

    useEffect(() => {
        const since = Timestamp.fromMillis(Date.now() - RANGE_MS[range]);
        const q = query(collection(db, HISTORY_COLLECTION), where("ts", ">=", since), orderBy("ts"));

        return onSnapshot(
            q,
            (snap) => {
                const points: HistoryPoint[] = [];
                for (const d of snap.docs) {
                    const data = d.data();
                    const ts = data.ts;
                    if (!(ts instanceof Timestamp)) continue;
                    points.push(toHistoryPoint(ts.toMillis(), data));
                }
                setState({ range, points, error: null });
            },
            (err) => {
                console.error("Error fetching boiler history:", err);
                setState({ range, points: [], error: "historyLoadFailed" });
            }
        );
    }, [range]);

    return {
        points: state.points,
        loading: state.range !== range,
        /** i18n key under "index." or null */
        error: state.range === range ? state.error : null,
    };
}
