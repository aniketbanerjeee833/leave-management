import { useCallback, useState } from "react";

import { getRows } from "@/utils/recordHelpers";

export default function usePersonRecords(trigger, label = "records") {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(
        async (personnelId) => {
            setLoading(true);
            setError("");

            try {
                const response = await trigger(
                    {
                        personnel_id: personnelId,
                        limit: 100,
                    },
                    false
                ).unwrap();

                setRecords(getRows(response));
            } catch (err) {
                console.error(`Failed to load ${label} history:`, err);

                setError(
                    err?.data?.message ||
                    `Unable to load ${label} history.`
                );

                setRecords([]);
            } finally {
                setLoading(false);
            }
        },
        [trigger, label]
    );

    const reset = useCallback(() => {
        setRecords([]);
        setError("");
    }, []);

    return { records, loading, error, load, reset };
}