import {useEffect, useState} from 'react';
import {API} from '../API';
import {END_POINT} from '../API/UrlProvider';

// Role of the logged-in user (e.g. "Super Admin"). Uses the redux value when it
// is already loaded, otherwise reads the profile once.
export const useUserRole = (user, authData) => {
  const [role, setRole] = useState(user?.loginType || null);

  useEffect(() => {
    if (user?.loginType) {
      setRole(user.loginType);
      return;
    }
    API.getAuthAPI(
      END_POINT.afterAuth.profile,
      authData?.sessionId,
      null,
      res => {
        if (res?.status) {
          setRole(res?.data?.data?.role || null);
        }
      },
    );
  }, [user?.loginType]);

  return {role, isSuperAdmin: role === 'Super Admin', roleLoaded: !!role};
};
