// import {TEST_URL, LIVE_URL} from '@env';

const TEST_URL = 'https://api.codeconnect.in/api/v1/';
// const TEST_URL = 'http://localhost:9000/api/v1/';
const LIVE_URL = 'https://api.codeconnect.in/api/v1/';
// const TEST_URL = 'http://13.200.34.99:9000/api/v1/';
// const LIVE_URL = 'http://13.200.34.99:9000/api/v1/';
const TEST_URL1 = 'https://f067-45-118-156-30.ngrok-free.app/api/v1/';

export const isProduction = false;
export const BASE_URL = !isProduction ? TEST_URL : LIVE_URL;

export const END_POINT = {
  preAuth: {
    login: 'signin',
    register: 'signup',
    requestOTP: 'forget-password/request-otp',
    verifyOTP: 'forget-password/verify-otp',
    resetPassword: 'forget-password/reset-password',
  },
  afterAuth: {
    dashboard: 'dashboard/metrics',
    CallHistory: 'call-history',
    profile: 'users/profile',
    getAllLead: 'lead',
    getFollowup: 'lead/follow-up',
    getImported: 'lead/imported',
    getOutsourced: 'lead/outsourced',
    lead_types: 'lead-types',
    stateList: 'locations/states/',
    callReport: 'call-report',
    bulkUpdate: 'bulkUpdate',
    manageReport: 'product-sale-report',
    getCallList: 'getCallList',
    users: 'users',
    productService: 'product-service',
    geolocation: "geo-location",
    profileUplode: "users/profile-img-uplode",
    calendar: "calendar",
    getNotification: "getNotification",
    seenUpdate : "seenUpdate",
    updateCompanyDetails : 'updateCompanyDetails',
    updateDepartment : 'updateDepartment/',
    // Lead-contact tracking — see leadTouch.service in backend.
    // POST: `lead/${leadId}/touch` records a Call/WhatsApp/Email tap.
    leadTouch: 'lead', // suffix `/${leadId}/touch` at call site
    engagementReport: 'reports/engagement-per-day',
    // Per-SIM Work/Personal config — PUT saves the logged-in user's own.
    simConfig: 'sim-config',
    appHeartbeat: 'users/app-heartbeat',
    // Call-recording upload (multipart 'file' + callHistoryId).
    callRecording: 'call-history/recording'
  },
};
