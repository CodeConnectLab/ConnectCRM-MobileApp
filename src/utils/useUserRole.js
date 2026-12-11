import {useEffect, useState} from 'react';
import {API} from '../API';
import {END_POINT} from '../API/UrlProvider';

// Role of the logged-in user (e.g. "Super Admin") and whether they are the company
// owner (the person who registered the company). Uses the redux values when they
// are already loaded, otherwise reads the profile once (older sessions).
export const useUserRole = (user, authData) => {
  const [role, setRole] = useState(user?.loginType || null);
  const [isCompanyOwner, setIsCompanyOwner] = useState(
    typeof user?.isCompanyOwner === 'boolean' ? user.isCompanyOwner : null,
  );

  useEffect(() => {
    const ownerKnown = typeof user?.isCompanyOwner === 'boolean';
    if (user?.loginType) setRole(user.loginType);
    if (ownerKnown) setIsCompanyOwner(user.isCompanyOwner);
    if (user?.loginType && ownerKnown) return;
    API.getAuthAPI(
      END_POINT.afterAuth.profile,
      authData?.sessionId,
      null,
      res => {
        if (res?.status) {
          const profile = res?.data?.data;
          if (!user?.loginType) setRole(profile?.role || null);
          if (!ownerKnown) setIsCompanyOwner(!!profile?.isCompanyOwner);
        }
      },
    );
  }, [user?.loginType, user?.isCompanyOwner, authData?.sessionId]);

  return {
    role,
    isSuperAdmin: role === 'Super Admin',
    isCompanyOwner: isCompanyOwner === true,
    roleLoaded: !!role,
  };
};
