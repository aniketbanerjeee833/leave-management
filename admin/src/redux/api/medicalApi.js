
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const medicalApi = createApi({
    reducerPath: "medicalApi",

    baseQuery: fetchBaseQuery({
        baseUrl: "http://192.168.1.45:4000/api/",
        credentials: "include",
    }),

    tagTypes: ["MedicalLeave"],

    endpoints: (builder) => ({

        // =========================
        // MEDICAL LEAVE APIs
        // =========================

        // Get all medical leaves with cursor pagination and filters
        getAllMedicalLeaves: builder.query({
            query: (params = {}) => ({
                url: "admin/medical-leaves",
                method: "GET",
                params,
            }),

            providesTags: (result) => [
                { type: "MedicalLeave", id: "LIST" },

                ...getArrayFromResponse(result, [
                    "data",
                    "medical_leaves",
                    "medicalLeaves",
                    "results",
                ]).map((medicalLeave) => ({
                    type: "MedicalLeave",
                    id: medicalLeave.medical_leave_id,
                })),
            ],
        }),

        // Get single medical leave by ID
        getMedicalLeaveById: builder.query({
            query: (medical_leave_id) => ({
                url: `admin/medical-leaves/${medical_leave_id}`,
                method: "GET",
            }),

            providesTags: (result, error, medical_leave_id) => [
                { type: "MedicalLeave", id: medical_leave_id },
            ],
        }),

        // Add medical leave
        addMedicalLeave: builder.mutation({
            query: (body) => ({
                url: "admin/medical-leaves",
                method: "POST",
                body,
            }),

            invalidatesTags: [
                { type: "MedicalLeave", id: "LIST" },
            ],
        }),

           addBulkMedicalLeaves: builder.mutation({
    query: (body) => ({
        url: "admin/medical-leaves/bulk",
        method: "POST",
        body,
    }),

    invalidatesTags: [
        { type: "MedicalLeave", id: "LIST" },
    ],
}),

        // Update medical leave
        updateMedicalLeave: builder.mutation({
            query: ({ medical_leave_id, ...body }) => ({
                url: `admin/medical-leaves/${medical_leave_id}`,
                method: "PUT",
                body,
            }),

            invalidatesTags: (result, error, { medical_leave_id }) => [
                { type: "MedicalLeave", id: medical_leave_id },
                { type: "MedicalLeave", id: "LIST" },
            ],
        }),
         // Delete medical leave
        deleteMedicalLeave: builder.mutation({
            query: (medical_leave_id) => ({
                url: `admin/medical-leaves/${medical_leave_id}`,
                method: "DELETE",
            }),

            invalidatesTags: (result, error, medical_leave_id) => [
                { type: "MedicalLeave", id: medical_leave_id },
                { type: "MedicalLeave", id: "LIST" },
            ],
        }),
        exportMedicalLeaveExcel: builder.query({
    query: (params = {}) => ({
        url: "admin/medical-leaves/export/excel",
        method: "GET",
        params,
        responseHandler: (response) => response.blob(),
    }),
}),

    }),
});

// =========================
// RESPONSE ARRAY HELPER
// =========================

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
    useGetAllMedicalLeavesQuery,
    useLazyGetAllMedicalLeavesQuery,

    useGetMedicalLeaveByIdQuery,
    useLazyGetMedicalLeaveByIdQuery,

    useAddMedicalLeaveMutation,
    useAddBulkMedicalLeavesMutation,
    useUpdateMedicalLeaveMutation,
    useDeleteMedicalLeaveMutation,
       useLazyExportMedicalLeaveExcelQuery

} = medicalApi;
