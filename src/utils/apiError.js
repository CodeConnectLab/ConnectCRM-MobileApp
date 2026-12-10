// The real reason a request failed, in words the user can act on.
export const apiErrorMessage = (res, action = 'Request failed') => {
  const server = res?.message || res?.error?.response?.data?.message;
  if (server && server !== 'Network Error') {
    // Joi messages quote the field name: "contactNumber" is required
    return String(server).replace(/"/g, '');
  }
  const status = res?.error?.response?.status;
  if (!status) {
    return `${action}: server not reachable. Please check your internet and try again.`;
  }
  return `${action} (server error ${status}). Please try again.`;
};
