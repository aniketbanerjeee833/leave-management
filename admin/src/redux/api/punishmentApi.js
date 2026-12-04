
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { personnelApi } from "./personnelApi";
import { bumpPersonnelRefresh } from "../reducer/personnelRefreshSlice";
const refreshPersonnel = async (arg, { dispatch, queryFulfilled }) => {
    try {
        await queryFulfilled;

        // Refresh RTK cache (other pages that mount later)
        dispatch(
            personnelApi.util.invalidateTags([
                { type: "Personnel", id: "LIST" },
            ])
        );

        // Refresh pages that are already mounted
        dispatch(bumpPersonnelRefresh());
    } catch {
        // No refresh if mutation fails
    }
};
export const punishmentApi = createApi({
    reducerPath: "punishmentApi",

    baseQuery: fetchBaseQuery({
        baseUrl: "http://192.168.1.45:4000/api/",
        credentials: "include",
    }),

    tagTypes: ["Punishment"],

    endpoints: (builder) => ({

        // =========================
        // PUNISHMENT APIs
        // =========================

        // Get all punishments with cursor pagination and filters
        getAllPunishments: builder.query({
            query: (params = {}) => ({
                url: "admin/punishments",
                method: "GET",
                params,
            }),

            providesTags: (result) => [
                { type: "Punishment", id: "LIST" },
                ...getArrayFromResponse(result, [
                    "data",
                    "punishments",
                    "results",
                ]).map((punishment) => ({
                    type: "Punishment",
                    id: punishment.punishment_id,
                })),
            ],
        }),

        // Get single punishment by ID
        getPunishmentById: builder.query({
            query: (punishment_id) => ({
                url: `admin/punishments/${punishment_id}`,
                method: "GET",
            }),

            providesTags: (result, error, punishment_id) => [
                { type: "Punishment", id: punishment_id },
            ],
        }),

        
addPunishment: builder.mutation({
    query: (body) => ({ url: "admin/punishments", method: "POST", body }),
    invalidatesTags: [{ type: "Punishment", id: "LIST" }],
    onQueryStarted: refreshPersonnel,
}),

   addBulkPunishments: builder.mutation({
    query: (body) => ({
        url: "admin/punishments/bulk",
        method: "POST",
        body,
    }),

    invalidatesTags: [
        { type: "Punishment", id: "LIST" },
    ],
}),

updatePunishment: builder.mutation({
    query: ({ punishment_id, ...body }) => ({
        url: `admin/punishments/${punishment_id}`,
        method: "PUT",
        body,
    }),
    invalidatesTags: (result, error, { punishment_id }) => [
        { type: "Punishment", id: punishment_id },
        { type: "Punishment", id: "LIST" },
    ],
    onQueryStarted: refreshPersonnel,
}),

deletePunishment: builder.mutation({
    query: (punishment_id) => ({
        url: `admin/punishments/${punishment_id}`,
        method: "DELETE",
    }),
    invalidatesTags: (result, error, punishment_id) => [
        { type: "Punishment", id: punishment_id },
        { type: "Punishment", id: "LIST" },
    ],
    onQueryStarted: refreshPersonnel,
}),
exportPunishmentsExcel: builder.query({
    query: (params = {}) => ({
        url: "admin/punishments/export/excel",
        method: "GET",
        params,
        responseHandler: (response) => response.blob(),
    }),
}),

    }),
});

// Safely extract arrays from different possible API response formats
function getArrayFromResponse(result, possibleKeys = []) {
    if (!result) return [];

    if (Array.isArray(result)) {
        return result;
    }

    for (const key of possibleKeys) {
        if (Array.isArray(result[key])) {
            return result[key];
        }
    }

    if (result.data && typeof result.data === "object") {
        for (const key of possibleKeys) {
            if (Array.isArray(result.data[key])) {
                return result.data[key];
            }
        }
    }

    return [];
}

// =========================
// GENERATED HOOKS
// =========================

export const {
    useGetAllPunishmentsQuery,
    useLazyGetAllPunishmentsQuery,
    useGetPunishmentByIdQuery,
    useLazyGetPunishmentByIdQuery,
    useAddPunishmentMutation,
    useAddBulkPunishmentsMutation,
    useUpdatePunishmentMutation,
    useDeletePunishmentMutation,
    useLazyExportPunishmentsExcelQuery
} = punishmentApi;
