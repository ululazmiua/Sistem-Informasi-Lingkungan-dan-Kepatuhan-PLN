import React from 'react';
import { Navigate } from 'react-router-dom';
import { getStoredUser, getToken } from '../../lib/api/http';
import { getRoleHomePath } from '../../lib/format';

export default function RouteGuard({ allowedRoles, children }) {
  const token = getToken();
  const user = getStoredUser();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return children;
}
