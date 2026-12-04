import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const leaveApi = createApi({
    reducerPath: "leaveApi",

    baseQuery: fetchBaseQuery({
        baseUrl: "http://192.168.1.45:4000/api/",
        credentials: "include",
    }),

    tagTypes: ["Leave"],

    endpoints: (builder) => ({

        // =========================
        // PERSONNEL APIs
        // =========================

        // Get all personnel with cursor pagination and filters

        // Update personnel


        // =========================
        // LEAVE APIs
        // =========================

        // Get all leaves with cursor pagination and filters
        getAllLeaves: builder.query({
            query: (params = {}) => ({
                url: "admin/leaves",
                method: "GET",
                params,
            }),

            providesTags: (result) => [
                { type: "Leave", id: "LIST" },
                ...getArrayFromResponse(result, [
                    "data",
                    "leaves",
                    "results",
                ]).map((leave) => ({
                    type: "Leave",
                    id: leave.leave_id,
                })),
            ],
        }),

        // Get single leave by ID
        getLeaveById: builder.query({
            query: (leave_id) => ({
                url: `admin/leaves/${leave_id}`,
                method: "GET",
            }),

            providesTags: (result, error, leave_id) => [
                { type: "Leave", id: leave_id },
            ],
        }),

        // Add leave
        addLeave: builder.mutation({
            query: (body) => ({
                url: "admin/leaves",
                method: "POST",
                body,
            }),

            invalidatesTags: [
                { type: "Leave", id: "LIST" },
            ],
        }),
        addBulkLeaves: builder.mutation({
            query: (body) => ({
                url: "admin/leaves/bulk",
                method: "POST",
                body,
            }),

            invalidatesTags: [
                { type: "Leave", id: "LIST" },
            ],
        }),

        // Update leave
        updateLeave: builder.mutation({
            query: ({ leave_id, ...body }) => ({
                url: `admin/leaves/${leave_id}`,
                method: "PUT",
                body,
            }),

            invalidatesTags: (result, error, { leave_id }) => [
                { type: "Leave", id: leave_id },
                { type: "Leave", id: "LIST" },
            ],
        }),

        // Delete leave
        deleteLeave: builder.mutation({
            query: (leave_id) => ({
                url: `admin/leaves/${leave_id}`,
                method: "DELETE",
            }),

            invalidatesTags: (result, error, leave_id) => [
                { type: "Leave", id: leave_id },
                { type: "Leave", id: "LIST" },
            ],
        }),
        exportPersonnelLeavesExcel: builder.query({
            query: (params = {}) => ({
                url: "admin/leaves/export/excel",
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
    // Personnel


    // Leaves
    useGetAllLeavesQuery,

    useLazyGetAllLeavesQuery,
    useGetLeaveByIdQuery,
    useLazyGetLeaveByIdQuery,
    useAddLeaveMutation,
    useAddBulkLeavesMutation,
    useUpdateLeaveMutation,
    useDeleteLeaveMutation,
    useLazyExportPersonnelLeavesExcelQuery,


} = leaveApi;